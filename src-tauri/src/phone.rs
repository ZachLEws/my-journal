//! The dialogs and files of an Android phone. Files are only reachable through addresses that
//! Kotlin can read (`FilesPlugin.kt`), so they are copied in and out of the app's own folder.

use std::{
    path::{Path, PathBuf},
    sync::Mutex,
};

use serde_json::{json, Value};
use tauri::{
    plugin::{Builder, PluginHandle, TauriPlugin},
    AppHandle, Manager, Wry,
};
use tauri_plugin_dialog::{DialogExt, FilePath};

use crate::api::Host;

struct Files(PluginHandle<Wry>);

pub fn plugin() -> TauriPlugin<Wry> {
    Builder::new("files")
        .setup(|app, api| {
            app.manage(Files(api.register_android_plugin("com.myjournal.rust", "FilesPlugin")?));
            Ok(())
        })
        .build()
}

pub struct Phone {
    app: AppHandle,
    /// Where the backup being written has to go.
    target: Mutex<Option<String>>,
}

impl Phone {
    pub fn new(app: AppHandle) -> Self {
        Self { app, target: Mutex::new(None) }
    }

    fn run(&self, command: &str, args: Value) -> Result<Value, String> {
        self.app.state::<Files>().0.run_mobile_plugin(command, args).map_err(|e| e.to_string())
    }

    /// A private copy of a chosen file, under its own name.
    fn copy_in(&self, file: FilePath, folder: &str) -> Option<PathBuf> {
        let found = self.run("importFile", json!({ "uri": file.to_string(), "folder": folder })).ok()?;
        found["path"].as_str().map(PathBuf::from)
    }
}

impl Host for Phone {
    fn pick_image(&self) -> Option<PathBuf> {
        let dialog = self.app.dialog().file().add_filter("Images", &["jpg", "jpeg", "png", "webp", "gif"]);
        self.copy_in(dialog.blocking_pick_file()?, "pictures")
    }
    fn pick_files(&self, one: bool) -> Vec<PathBuf> {
        let dialog = self.app.dialog().file();
        let files = if one {
            dialog.blocking_pick_file().into_iter().collect()
        } else {
            dialog.blocking_pick_files().unwrap_or_default()
        };
        files.into_iter().filter_map(|file| self.copy_in(file, "documents")).collect()
    }
    fn save_backup_path(&self) -> Option<PathBuf> {
        let chosen = self.app.dialog().file().set_file_name("my-journal-backup.json").blocking_save_file()?;
        *self.target.lock().ok()? = Some(chosen.to_string());
        Some(self.app.path().app_cache_dir().ok()?.join("backup.json"))
    }
    fn finish_backup(&self, written: &Path) -> Result<(), String> {
        let target = self.target.lock().map_err(|e| e.to_string())?.take();
        let result = self.run("exportFile", json!({ "path": written, "uri": target }));
        let _ = std::fs::remove_file(written);
        result.map(drop)
    }
    fn open_backup_path(&self) -> Option<PathBuf> {
        self.copy_in(self.app.dialog().file().blocking_pick_file()?, "backups")
    }
    fn open_file(&self, path: &str) {
        let _ = self.run("openFile", json!({ "path": path }));
    }
    fn show_file(&self, path: &str) {
        self.open_file(path);
    }
    fn open_external(&self, url: &str) {
        let _ = tauri_plugin_opener::OpenerExt::opener(&self.app).open_url(url, None::<&str>);
    }
}
