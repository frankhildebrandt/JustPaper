use tauri::{AppHandle, Manager, RunEvent, Runtime};

const MAIN_WINDOW: &str = "main";

/**
 * Routes app-level quits (Dock, Cmd+Q, logout) through the main window's close
 * request, so the frontend can land autosaves and ask about unsaved changes.
 */
pub fn handle<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
    // Explicit exit codes (including an updater restart) must pass through.
    let RunEvent::ExitRequested {
        api, code: None, ..
    } = event
    else {
        return;
    };
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        api.prevent_exit();
        let _ = window.close();
    }
}
