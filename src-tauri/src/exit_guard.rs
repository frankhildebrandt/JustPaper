use tauri::{AppHandle, Manager, RunEvent, Runtime};

use crate::windows;

/**
 * Routes app-level quits (Dock, Cmd+Q, logout) through every window's close
 * request, so each frontend can land autosaves and ask about unsaved changes.
 */
pub fn handle<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
    // Explicit exit codes (including an updater restart) must pass through.
    let RunEvent::ExitRequested {
        api, code: None, ..
    } = event
    else {
        return;
    };
    if !app.webview_windows().is_empty() {
        api.prevent_exit();
        windows::close_all(app);
    }
}
