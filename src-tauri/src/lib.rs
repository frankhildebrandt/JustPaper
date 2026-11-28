mod exit_guard;
mod navigation;
mod project;
mod updates;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(navigation::guard())
        .invoke_handler(tauri::generate_handler![
            project::list_project_files,
            project::list_project_assets,
            project::search_project,
            project::read_project_notes,
            updates::can_self_update,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| exit_guard::handle(app, &event));
}
