use std::{
    fs,
    path::PathBuf,
    sync::{
        atomic::{AtomicBool, Ordering},
        Mutex,
    },
    thread::{self, Thread},
    time::Duration,
};

use serde::{Deserialize, Serialize};
use tauri::{Manager, Monitor, PhysicalPosition, PhysicalSize, State, WebviewWindow, WindowEvent};

// The same sizes as src/shared/canvas.ts: the open book, its bookmarks and room for the shadow.
const CANVAS_WIDTH: f64 = 540.0 * 2.0 + 176.0 + 24.0 * 2.0;
const CANVAS_HEIGHT: f64 = 740.0 + 24.0 * 2.0;
const MIN_WIDTH: f64 = 880.0;
const RATIO: f64 = CANVAS_WIDTH / CANVAS_HEIGHT;

/// In physical pixels.
#[derive(Clone, Copy, Default, Serialize, Deserialize)]
struct Bounds {
    x: f64,
    y: f64,
    width: f64,
    height: f64,
}

struct Area {
    bounds: Bounds,
    scale: f64,
}

fn work_area(monitor: &Monitor) -> Area {
    let area = monitor.work_area();
    let bounds = Bounds {
        x: area.position.x as f64,
        y: area.position.y as f64,
        width: area.size.width as f64,
        height: area.size.height as f64,
    };
    Area { bounds, scale: monitor.scale_factor() }
}

fn overlap(a: Bounds, b: Bounds) -> f64 {
    let width = (a.x + a.width).min(b.x + b.width) - a.x.max(b.x);
    let height = (a.y + a.height).min(b.y + b.height) - a.y.max(b.y);
    width.max(0.0) * height.max(0.0)
}

/// The screen a rectangle is on.
fn screen_of(window: &WebviewWindow, at: Bounds) -> Option<Area> {
    let monitors = window.available_monitors().ok()?;
    let best = monitors.iter().map(work_area).filter(|a| overlap(a.bounds, at) > 0.0);
    best.max_by(|a, b| overlap(a.bounds, at).total_cmp(&overlap(b.bounds, at)))
        .or_else(|| window.primary_monitor().ok().flatten().as_ref().map(work_area))
}

/// A rectangle with the book's proportions that fits on the screen.
fn fit(area: &Area, x: f64, y: f64, width: f64) -> Bounds {
    let screen = area.bounds;
    let w = width.min(screen.width).min(screen.height * RATIO).max(MIN_WIDTH * area.scale).round();
    let h = (w / RATIO).round();
    let keep = |v: f64, start: f64, room: f64| v.max(start).min(start + room.max(0.0)).round();
    Bounds { x: keep(x, screen.x, screen.width - w), y: keep(y, screen.y, screen.height - h), width: w, height: h }
}

fn centred(area: &Area, width: f64) -> Bounds {
    let size = fit(area, area.bounds.x, area.bounds.y, width);
    Bounds {
        x: area.bounds.x + ((area.bounds.width - size.width) / 2.0).round(),
        y: area.bounds.y + ((area.bounds.height - size.height) / 2.0).round(),
        ..size
    }
}

fn bounds(window: &WebviewWindow) -> tauri::Result<Bounds> {
    let (at, size) = (window.outer_position()?, window.inner_size()?);
    Ok(Bounds { x: at.x as f64, y: at.y as f64, width: size.width as f64, height: size.height as f64 })
}

// The size is always given again: moving alone can make it drift on scaled screens.
fn place(window: &WebviewWindow, to: Bounds) {
    let _ = window.set_position(PhysicalPosition::new(to.x as i32, to.y as i32));
    let _ = window.set_size(PhysicalSize::new(to.width as u32, to.height as u32));
}

#[derive(Default)]
struct Drag {
    start: Bounds,
    before: Option<Bounds>, // size to return to after "maximize"
}

pub struct WindowState {
    drag: Mutex<Drag>,
    through: AtomicBool,
    watcher: Thread,
}

/// While clicks pass through, the page is told where the pointer is so it can take them back.
fn watch_pointer(window: WebviewWindow) {
    let mut last = None;
    loop {
        if !window.state::<WindowState>().through.load(Ordering::SeqCst) {
            last = None;
            thread::park();
            continue;
        }
        thread::sleep(Duration::from_millis(30));
        let (Ok(pointer), Ok(at), Ok(scale)) =
            (window.cursor_position(), window.inner_position(), window.scale_factor())
        else {
            continue;
        };
        let point = (((pointer.x - at.x as f64) / scale).round(), ((pointer.y - at.y as f64) / scale).round());
        if last != Some(point) {
            last = Some(point);
            let _ = window.eval(format!("window.__journalHover?.({}, {})", point.0, point.1));
        }
    }
}

pub fn set_up(window: WebviewWindow, data_dir: PathBuf) {
    let file = data_dir.join("window.json");
    let saved: Option<Bounds> = fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok());
    if let Some(area) = screen_of(&window, saved.unwrap_or_default()) {
        let to = match saved {
            Some(s) => fit(&area, s.x, s.y, s.width),
            None => centred(&area, CANVAS_WIDTH * area.scale),
        };
        place(&window, to);
    }

    let watched = window.clone();
    // The watcher needs the state, so it starts parked and is woken after the state exists.
    let watcher = thread::spawn(move || {
        thread::park();
        watch_pointer(watched)
    });
    window.manage(WindowState {
        drag: Default::default(),
        through: AtomicBool::new(false),
        watcher: watcher.thread().clone(),
    });

    let closing = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { .. } = event {
            if let Ok(Ok(text)) = bounds(&closing).map(|b| serde_json::to_string(&b)) {
                let _ = fs::write(&file, text);
            }
        }
    });
}

/// Moving, resizing and the buttons that a title bar would normally provide.
#[tauri::command]
pub fn window_action(window: WebviewWindow, state: State<'_, WindowState>, action: &str, a: f64, b: f64) {
    let Ok(current) = bounds(&window) else { return };
    let scale = window.scale_factor().unwrap_or(1.0);
    let mut drag = state.drag.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let start = drag.start;
    match action {
        "minimize" => drop(window.minimize()),
        "close" => drop(window.close()),
        "passthrough" => {
            state.through.store(a != 0.0, Ordering::SeqCst);
            let _ = window.set_ignore_cursor_events(a != 0.0);
            state.watcher.unpark();
        }
        "grab" => drag.start = current,
        "move" => place(&window, Bounds { x: (start.x + a * scale).round(), y: (start.y + b * scale).round(), ..start }),
        "resize" => {
            if let Some(area) = screen_of(&window, start) {
                place(&window, fit(&area, start.x, start.y, start.width + (a * scale).max(b * scale * RATIO)));
            }
        }
        "maximize" => {
            let Some(area) = screen_of(&window, current) else { return };
            let largest = centred(&area, f64::INFINITY);
            match drag.before {
                Some(before) if current.width >= largest.width - 2.0 => place(&window, before),
                _ => {
                    drag.before = Some(current);
                    place(&window, largest);
                }
            }
        }
        _ => {}
    }
}
