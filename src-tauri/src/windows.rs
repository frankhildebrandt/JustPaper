use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{
        atomic::{AtomicU32, Ordering},
        Mutex,
    },
};

use serde::Serialize;
use tauri::{
    menu::MenuEvent, AppHandle, Emitter, Manager, Runtime, State, WebviewWindow,
    WebviewWindowBuilder, Window, WindowEvent,
};

use crate::{access, target::Target};

const OPENING_EVENT: &str = "justpaper://opening";
const MENU_EVENT: &str = "justpaper://menu";

/// What every window shows, as reported by its frontend.
#[derive(Default)]
pub struct Windows {
    documents: Mutex<HashMap<String, WindowDocument>>,
    created: AtomicU32,
}

#[derive(Default)]
struct WindowDocument {
    path: Option<PathBuf>,
    title: String,
    /// The user has something in it, so other files must not replace it.
    in_use: bool,
    /// Waits here until the frontend asks for it, even while it still loads.
    opening: Option<Target>,
}

#[derive(Debug, PartialEq)]
enum Placement {
    Existing(String),
    NewWindow,
}

#[derive(Serialize)]
pub struct WindowStatus {
    window: String,
    title: String,
    path: Option<PathBuf>,
    focused: bool,
}

/**
 * Opens what the user chose outside the app and gives the app access to it.
 */
pub fn open<R: Runtime>(app: &AppHandle<R>, target: Target) -> tauri::Result<()> {
    access::grant(app, &target)?;
    show_target(app, target)
}

/// Show `target` where it belongs: the window that already has it, an unused
/// window, or a new one.
fn show_target<R: Runtime>(app: &AppHandle<R>, target: Target) -> tauri::Result<()> {
    let windows = app.state::<Windows>();
    let labels = labels(app);
    let label = {
        let mut documents = windows.documents.lock().unwrap();
        match place(&documents, &labels, &target) {
            Placement::NewWindow => None,
            Placement::Existing(label) => {
                let document = documents.entry(label.clone()).or_default();
                document.opening = Some(target.clone());
                Some(label)
            }
        }
    };
    let Some(label) = label else {
        return create(app, Some(target));
    };
    app.emit_to(&label, OPENING_EVENT, ())?;
    match app.get_webview_window(&label) {
        Some(window) => bring_to_front(&window),
        None => Ok(()),
    }
}

/// Without any window the app is still starting: macOS announces a file before
/// the first window exists, and that window then takes it.
fn labels<R: Runtime>(app: &AppHandle<R>) -> Vec<String> {
    let open = app.webview_windows();
    if open.is_empty() {
        return vec![app.config().app.windows[0].label.clone()];
    }
    open.into_keys().collect()
}

fn place(
    documents: &HashMap<String, WindowDocument>,
    labels: &[String],
    target: &Target,
) -> Placement {
    let shows = |label: &&String| {
        documents
            .get(*label)
            .is_some_and(|document| document.shows(&target.path))
    };
    let unused = |label: &&String| {
        documents
            .get(*label)
            .is_none_or(|document| !document.in_use && document.opening.is_none())
    };
    labels
        .iter()
        .find(shows)
        .or_else(|| labels.iter().find(unused))
        .map_or(Placement::NewWindow, |label| {
            Placement::Existing(label.clone())
        })
}

impl WindowDocument {
    fn shows(&self, path: &Path) -> bool {
        let opening = self.opening.as_ref().map(|target| target.path.as_path());
        opening.or(self.path.as_deref()) == Some(path)
    }
}

/// Clone the configured window, a little offset so it does not hide the last one.
pub fn create<R: Runtime>(app: &AppHandle<R>, opening: Option<Target>) -> tauri::Result<()> {
    let windows = app.state::<Windows>();
    let number = windows.created.fetch_add(1, Ordering::Relaxed) + 1;
    let mut config = app.config().app.windows[0].clone();
    config.label = format!("paper-{number}");
    windows.documents.lock().unwrap().insert(
        config.label.clone(),
        WindowDocument {
            opening,
            ..Default::default()
        },
    );
    let previous = focused(app);
    let window = WebviewWindowBuilder::from_config(app, &config)?.build()?;
    if let Some(position) = previous.and_then(|window| window.outer_position().ok()) {
        window.set_position(tauri::PhysicalPosition::new(
            position.x + 48,
            position.y + 48,
        ))?;
    }
    window.set_focus()
}

/// Bring JustPaper forward without changing what it shows.
#[cfg_attr(
    not(unix),
    expect(dead_code, reason = "only the control socket needs it")
)]
pub fn show<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<()> {
    match focused(app).or_else(|| app.webview_windows().into_values().next()) {
        Some(window) => bring_to_front(&window),
        None => create(app, None),
    }
}

/**
 * Runs a menu entry in the focused window. All windows share one menu bar on
 * macOS, so the entry itself does not know its window. Without focus, a window
 * comes to the front first, so the user sees what the entry acts on.
 */
pub fn run_menu_entry<R: Runtime>(app: &AppHandle<R>, event: MenuEvent) {
    let window = focused(app).or_else(|| {
        let window = app.webview_windows().into_values().next()?;
        bring_to_front(&window).ok()?;
        Some(window)
    });
    if let Some(window) = window {
        let _ = app.emit_to(window.label(), MENU_EVENT, event.id().as_ref());
    }
}

fn focused<R: Runtime>(app: &AppHandle<R>) -> Option<WebviewWindow<R>> {
    app.webview_windows()
        .into_values()
        .find(|window| window.is_focused().unwrap_or(false))
}

fn bring_to_front<R: Runtime>(window: &WebviewWindow<R>) -> tauri::Result<()> {
    window.unminimize()?;
    window.show()?;
    window.set_focus()
}

#[cfg_attr(
    not(unix),
    expect(dead_code, reason = "only the control socket needs it")
)]
pub fn status<R: Runtime>(app: &AppHandle<R>) -> Vec<WindowStatus> {
    // Reading the focus waits for the main thread, which may itself wait for
    // the documents, so it happens before they are locked.
    let mut open = app
        .webview_windows()
        .into_iter()
        .map(|(label, window)| (label, window.is_focused().unwrap_or(false)))
        .collect::<Vec<_>>();
    open.sort();
    let windows = app.state::<Windows>();
    let documents = windows.documents.lock().unwrap();
    open.into_iter()
        .map(|(window, focused)| {
            let document = documents.get(&window);
            WindowStatus {
                title: document.map_or_else(String::new, |document| document.title.clone()),
                path: document.and_then(|document| document.path.clone()),
                focused,
                window,
            }
        })
        .collect()
}

/// Ask every window to close; each one lands its own unsaved work first.
pub fn close_all<R: Runtime>(app: &AppHandle<R>) {
    for window in app.webview_windows().into_values() {
        let _ = window.close();
    }
}

pub fn forget_closed<R: Runtime>(window: &Window<R>, event: &WindowEvent) {
    if let WindowEvent::Destroyed = event {
        let windows = window.state::<Windows>();
        windows.documents.lock().unwrap().remove(window.label());
    }
}

#[tauri::command]
pub fn take_opening(window: WebviewWindow, windows: State<'_, Windows>) -> Option<Target> {
    let mut documents = windows.documents.lock().unwrap();
    let document = documents.get_mut(window.label())?;
    let opening = document.opening.take();
    document.in_use |= opening.is_some();
    opening
}

#[tauri::command]
pub fn report_document(
    window: WebviewWindow,
    windows: State<'_, Windows>,
    path: Option<PathBuf>,
    title: String,
    blank: bool,
) -> Result<(), String> {
    window
        .set_title(&title)
        .map_err(|error| error.to_string())?;
    let mut documents = windows.documents.lock().unwrap();
    let document = documents.entry(window.label().into()).or_default();
    document.path = path;
    document.title = title;
    document.in_use = !blank;
    Ok(())
}

/// Gives no extra file access; the frontend still reads through its scope.
#[tauri::command(async)]
pub fn open_window(app: AppHandle, path: Option<PathBuf>, line: Option<u32>) -> Result<(), String> {
    match path {
        Some(path) => show_target(&app, Target::new(path, line)),
        None => create(&app, None),
    }
    .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn is_only_window(app: AppHandle) -> bool {
    app.webview_windows().len() == 1
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    close_all(&app);
}

#[cfg(test)]
mod tests {
    use super::*;

    fn document(path: Option<&str>, in_use: bool) -> WindowDocument {
        WindowDocument {
            path: path.map(PathBuf::from),
            in_use,
            ..Default::default()
        }
    }

    fn target(path: &str) -> Target {
        Target::new(PathBuf::from(path), None)
    }

    #[test]
    fn prefers_the_window_with_the_file_then_an_unused_one_then_a_new_one() {
        let labels = ["main", "paper-1"].map(String::from);
        let mut documents = HashMap::from([
            ("main".to_string(), document(None, false)),
            ("paper-1".to_string(), document(Some("/a.md"), true)),
        ]);
        let existing = |label: &str| Placement::Existing(label.into());
        assert_eq!(
            place(&documents, &labels, &target("/a.md")),
            existing("paper-1")
        );
        assert_eq!(
            place(&documents, &labels, &target("/b.md")),
            existing("main")
        );

        documents.get_mut("main").unwrap().opening = Some(target("/b.md"));
        assert_eq!(
            place(&documents, &labels, &target("/b.md")),
            existing("main")
        );
        assert_eq!(
            place(&documents, &labels, &target("/c.md")),
            Placement::NewWindow
        );
    }

    #[test]
    fn uses_a_window_that_has_not_reported_yet() {
        let labels = ["main".to_string()];
        assert_eq!(
            place(&HashMap::new(), &labels, &target("/a.md")),
            Placement::Existing("main".into())
        );
    }
}
