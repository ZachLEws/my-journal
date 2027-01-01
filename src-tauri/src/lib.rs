pub mod api;
mod backup;
mod check;
mod covers;
mod db;
mod paths;
#[cfg(mobile)]
mod phone;
mod records;
mod search;
#[cfg(desktop)]
mod window;

use std::{fs, path::PathBuf, sync::Arc};

use api::{Host, Journal, API_METHODS};
use serde_json::Value;
use tauri::{http, AppHandle, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::DialogExt;

#[cfg(desktop)]
type Device = Desktop;
#[cfg(mobile)]
type Device = phone::Phone;

/// The dialogs and programs of the computer, as the journal needs them.
#[cfg(desktop)]
struct Desktop(AppHandle);

#[cfg(desktop)]
impl Desktop {
    fn dialog(&self) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
        let dialog = self.0.dialog().file();
        match self.0.get_webview_window("main") {
            Some(window) => dialog.set_parent(&window),
            None => dialog,
        }
    }
    fn new(app: AppHandle) -> Self {
        Self(app)
    }
    fn backups(&self) -> tauri_plugin_dialog::FileDialogBuilder<tauri::Wry> {
        self.dialog().add_filter("My Journal", &["json"])
    }
}

#[cfg(desktop)]
impl Host for Desktop {
    fn pick_image(&self) -> Option<PathBuf> {
        let dialog = self.dialog().add_filter("Images", &["jpg", "jpeg", "png", "webp", "gif"]);
        dialog.blocking_pick_file().and_then(|f| f.into_path().ok())
    }
    fn pick_files(&self, one: bool) -> Vec<PathBuf> {
        let files = if one {
            self.dialog().blocking_pick_file().into_iter().collect()
        } else {
            self.dialog().blocking_pick_files().unwrap_or_default()
        };
        files.into_iter().filter_map(|f| f.into_path().ok()).collect()
    }
    fn save_backup_path(&self) -> Option<PathBuf> {
        let dialog = self.backups().set_file_name("my-journal-backup.json");
        dialog.blocking_save_file().and_then(|f| f.into_path().ok())
    }
    fn open_backup_path(&self) -> Option<PathBuf> {
        self.backups().blocking_pick_file().and_then(|f| f.into_path().ok())
    }
    fn open_file(&self, path: &str) {
        if tauri_plugin_opener::open_path(path, None::<&str>).is_err() {
            self.show_file(path);
        }
    }
    fn show_file(&self, path: &str) {
        let _ = tauri_plugin_opener::reveal_item_in_dir(path);
    }
    fn open_external(&self, url: &str) {
        let _ = tauri_plugin_opener::open_url(url, None::<&str>);
    }
}

#[tauri::command]
async fn api(
    journal: State<'_, Arc<Journal>>,
    app: AppHandle,
    method: String,
    args: Vec<Value>,
) -> Result<Value, String> {
    let journal = journal.inner().clone();
    // Dialogs and downloads wait, so they run away from the window's thread.
    tauri::async_runtime::spawn_blocking(move || journal.call(&Device::new(app), &method, &args))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn open_web_page(app: AppHandle, url: String) {
    if url.starts_with("https:") {
        Device::new(app).open_external(&url);
    }
}

fn cover(journal: &Journal, path: &str) -> http::Response<Vec<u8>> {
    let name = path.trim_start_matches('/');
    let found = covers::is_cover_name(name).then(|| fs::read(journal.cover_dir.join(name)).ok()).flatten();
    let response = http::Response::builder();
    match found {
        Some(bytes) => response.header("Content-Type", covers::content_type(name)).body(bytes),
        None => response.status(404).body(Vec::new()),
    }
    .expect("a valid response")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // Two copies writing to the same database would be a problem, so only one instance runs.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }));
    #[cfg(mobile)]
    let builder = builder.plugin(phone::plugin());
    builder
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .register_uri_scheme_protocol("cover", |context, request| {
            cover(&context.app_handle().state::<Arc<Journal>>(), request.uri().path())
        })
        .invoke_handler(tauri::generate_handler![
            api,
            open_web_page,
            #[cfg(desktop)]
            window::window_action
        ])
        .setup(|app| {
            // Lets tests run against a throwaway folder instead of the real journal.
            let test_dir = std::env::var_os("JOURNAL_DATA_DIR").map(PathBuf::from);
            let data = match &test_dir {
                Some(dir) => dir.clone(),
                None => app.path().app_data_dir()?,
            };
            let locale = sys_locale::get_locale().unwrap_or_else(|| "en".into());
            app.manage(Arc::new(Journal::open(&data, locale)?));

            let methods = serde_json::to_string(API_METHODS)?;
            let mut builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .initialization_script(include_str!("bridge.js").replace("__API_METHODS__", &methods))
                .on_navigation(|url| {
                    let dev = cfg!(debug_assertions) && url.host_str() == Some("localhost");
                    dev || url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost")
                });
            #[cfg(desktop)]
            {
                builder = builder
                    .title("My Journal")
                    // No frame and no background: the book is the window.
                    .decorations(false)
                    .transparent(true)
                    .shadow(false)
                    .resizable(false)
                    .maximizable(false)
                    .visible(false)
                    // The bookmarks are dragged with the page's own drag and drop.
                    .disable_drag_drop_handler()
                    .on_page_load(|window, payload| {
                        if payload.event() == tauri::webview::PageLoadEvent::Finished {
                            let _ = window.show();
                        }
                    });
            }
            if let Some(dir) = test_dir {
                builder = builder.data_directory(dir.join("webview"));
            }
            let window = builder.build()?;
            #[cfg(desktop)]
            window::set_up(window, data);
            #[cfg(mobile)]
            let _ = (window, data);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running My Journal");
}

#[cfg(test)]
mod tests;
