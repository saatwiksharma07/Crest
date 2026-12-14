use crate::settings::AppState;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Latest pointer state, so a webview that loads after the pointer event can
/// catch up instead of missing the first hover.
static INSIDE: AtomicBool = AtomicBool::new(false);

/// While a screenshot is being dragged out of the island, keep the window
/// interactive: the cursor leaves the hit rect, and flipping to click-through
/// mid-drag would cancel the OS drop.
static DRAGGING: AtomicBool = AtomicBool::new(false);

pub fn inside() -> bool {
    INSIDE.load(Ordering::Relaxed)
}

pub fn set_dragging(active: bool) {
    DRAGGING.store(active, Ordering::Relaxed);
}

/// Watches the real cursor and flips the window between interactive and
/// click-through. Polls at 120ms (8Hz) when visible, 500ms when hidden.
/// This is sufficient for hover detection while dramatically reducing CPU/memory.
pub fn spawn(app: AppHandle) {
    std::thread::spawn(move || {
        let mut last_inside: Option<bool> = None;
        const POLL_VISIBLE: u64 = 120;  // 8 Hz - smooth enough for hover
        const POLL_HIDDEN: u64 = 500;   // 2 Hz when hidden
        const POLL_DRAGGING: u64 = 50;  // 20 Hz during drag

        loop {
            let (window, visible) = match app.get_webview_window("main") {
                Some(window) => {
                    let visible = window.is_visible().unwrap_or(true);
                    (window, visible)
                }
                None => {
                    std::thread::sleep(Duration::from_millis(POLL_HIDDEN));
                    continue;
                }
            };

            if !visible {
                last_inside = None;
                std::thread::sleep(Duration::from_millis(POLL_HIDDEN));
                continue;
            }

            if DRAGGING.load(Ordering::Relaxed) {
                let _ = window.set_ignore_cursor_events(false);
                last_inside = Some(true);
                std::thread::sleep(Duration::from_millis(POLL_DRAGGING));
                continue;
            }

            let rect = { *app.state::<AppState>().hit.lock().unwrap() };
            let (cursor, origin, scale) = (
                app.cursor_position(),
                window.outer_position(),
                window.scale_factor().unwrap_or(1.0),
            );

            if let (Ok(cursor), Ok(origin)) = (cursor, origin) {
                let left = origin.x as f64 + rect.x * scale;
                let top = origin.y as f64 + rect.y * scale;
                let inside = cursor.x >= left
                    && cursor.x <= left + rect.w * scale
                    && cursor.y >= top
                    && cursor.y <= top + rect.h * scale;

                if last_inside != Some(inside) {
                    INSIDE.store(inside, Ordering::Relaxed);
                    let _ = window.set_ignore_cursor_events(!inside);
                    if inside {
                        let _ = app.emit("crest:pointer-in", ());
                    } else {
                        let _ = app.emit("crest:pointer-out", ());
                    }
                    last_inside = Some(inside);
                }
            }

            std::thread::sleep(Duration::from_millis(POLL_VISIBLE));
        }
    });
}
