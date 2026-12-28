mod access;
mod assistant;
mod cli;
#[cfg(unix)]
mod control;
#[cfg(target_os = "macos")]
mod exit_guard;
mod navigation;
mod project;
#[cfg(unix)]
mod protocol;
#[cfg(target_os = "macos")]
mod spelling;
mod target;
mod updates;
mod windows;

use std::process::ExitCode;

use target::Target;
use tauri::{AppHandle, RunEvent};

/**
 * Starts the app, or passes files from the terminal to the running one.
 */
pub fn run() -> ExitCode {
    match cli::start() {
        cli::Start::Done(code) => code,
        cli::Start::App(targets) => {
            run_app(targets);
            ExitCode::SUCCESS
        }
    }
}

fn run_app(targets: Vec<Target>) {
    #[cfg(target_os = "macos")]
    spelling::enable_by_default();
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        // Remembers files the user opened outside the static scope; needs the fs plugin first.
        .plugin(tauri_plugin_persisted_scope::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(navigation::guard())
        .manage(windows::Windows::default())
        .manage(assistant::Requests::default())
        .invoke_handler(tauri::generate_handler![
            access::grant_document_access,
            access::is_file_there,
            #[cfg(unix)]
            access::find_document,
            access::wait_for_access,
            assistant::assistant_ask,
            assistant::assistant_cancel,
            assistant::assistant_account,
            assistant::assistant_models,
            assistant::assistant_sign_in,
            assistant::assistant_sign_out,
            assistant::instructions::read_instruction,
            assistant::instructions::open_instruction,
            assistant::instructions::reset_instruction,
            assistant::style::read_style,
            assistant::style::write_style,
            assistant::style::open_style,
            project::list_project_files,
            project::list_project_assets,
            project::search_project,
            project::read_project_notes,
            #[cfg(target_os = "macos")]
            spelling::check_spelling,
            #[cfg(target_os = "macos")]
            spelling::spelling_guesses,
            #[cfg(target_os = "macos")]
            spelling::learn_spelling,
            updates::can_self_update,
            windows::take_opening,
            windows::report_document,
            windows::open_window,
            windows::is_only_window,
            windows::quit_app,
        ])
        .on_window_event(windows::forget_closed)
        .on_window_event(assistant::cancel_closed)
        .on_menu_event(windows::run_menu_entry)
        .setup(|app| {
            #[cfg(target_os = "macos")]
            close_all_on_system_quit(app.handle().clone());
            open_all(app.handle(), targets);
            #[cfg(unix)]
            if let Err(error) = control::serve(app.handle().clone()) {
                eprintln!("justpaper: control socket unavailable: {error}");
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(handle_event);
}

/// Sends quits from the system the way of Cmd+Q, so no window loses its text.
#[cfg(target_os = "macos")]
fn close_all_on_system_quit(app: AppHandle) {
    exit_guard::on_system_quit(move || windows::close_all(&app));
}

#[cfg_attr(
    not(target_os = "macos"),
    expect(unused_variables, reason = "only macOS announces files as an event")
)]
fn handle_event(app: &AppHandle, event: RunEvent) {
    #[cfg(target_os = "macos")]
    if let RunEvent::Opened { urls } = &event {
        let paths = urls.iter().filter_map(|url| url.to_file_path().ok());
        open_all(app, paths.map(|path| Target::new(path, None)));
    }
}

fn open_all(app: &AppHandle, targets: impl IntoIterator<Item = Target>) {
    for target in targets {
        if let Err(error) = windows::open(app, target) {
            eprintln!("justpaper: {error}");
        }
    }
}
