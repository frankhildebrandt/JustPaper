use std::{fs, io, path::PathBuf};

use tauri::{AppHandle, Manager, Runtime};

use crate::{target::Target, windows};

/// An ordinary document, so the user can read, change, and empty it.
const FILE_NAME: &str = "Mein Stil.md";

const TEMPLATE: &str =
    "# Mein Stil\n\nHier steht, was die KI über dein Schreiben weiß. Ändere es, wie du magst.\n";

#[tauri::command]
pub fn read_style(app: AppHandle) -> Result<String, String> {
    match fs::read_to_string(style_path(&app)?) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(TEMPLATE.into()),
        result => result.map_err(|error| error.to_string()),
    }
}

#[tauri::command]
pub fn write_style(app: AppHandle, text: &str) -> Result<(), String> {
    fs::write(style_path(&app)?, text).map_err(|error| error.to_string())
}

/// Shows the style profile in a window of its own.
#[tauri::command]
pub async fn open_style(app: AppHandle) -> Result<(), String> {
    let path = style_path(&app)?;
    if !path.exists() {
        fs::write(&path, TEMPLATE).map_err(|error| error.to_string())?;
    }
    windows::open(&app, Target::new(path, None)).map_err(|error| error.to_string())
}

fn style_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let folder = app
        .path()
        .app_config_dir()
        .map_err(|error| error.to_string())?;
    fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    Ok(folder.join(FILE_NAME))
}
