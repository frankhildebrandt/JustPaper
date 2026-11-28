use tauri::{AppHandle, Manager, RunEvent, Runtime};

const MAIN_WINDOW: &str = "main";

/**
 * Routes app-level quits (Dock, Cmd+Q, logout) through the main window's close
 * request, so the frontend can land autosaves and ask about unsaved changes.
 */
pub fn handle<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
    let RunEvent::ExitRequested { api, code, .. } = event else {
        return;
    };
    let window = app.get_webview_window(MAIN_WINDOW);
    if should_intercept(*code, window.is_some()) {
        api.prevent_exit();
        if let Some(window) = window {
            let _ = window.close();
        }
    }
}

/**
 * Returns whether an exit request must wait for the window: only user-initiated
 * quits (no explicit exit code) while the main window is still open.
 */
fn should_intercept(code: Option<i32>, has_main_window: bool) -> bool {
    code.is_none() && has_main_window
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn intercepts_a_user_quit_while_the_window_is_open() {
        assert!(should_intercept(None, true));
    }

    #[test]
    fn lets_the_app_exit_after_the_window_closed() {
        assert!(!should_intercept(None, false));
    }

    #[test]
    fn never_blocks_an_explicit_exit_code() {
        assert!(!should_intercept(Some(0), true));
    }
}
