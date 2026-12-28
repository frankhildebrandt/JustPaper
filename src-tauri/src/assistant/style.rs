use std::{
    fs, io,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Manager, Runtime};

use crate::{target::Target, windows};

/// An ordinary document, so the user can read, change, and empty it.
const FILE_NAME: &str = "Mein Stil.md";

const TEMPLATE: &str =
    "# Mein Stil\n\nHier steht, was die KI über dein Schreiben weiß. Ändere es, wie du magst.\n";

#[tauri::command]
pub fn read_style(app: AppHandle) -> Result<String, String> {
    read(&style_path(&app)?)
}

/// Replaces the style profile, unless it is no longer the `expected` one.
#[tauri::command]
pub fn write_style(app: AppHandle, text: &str, expected: &str) -> Result<(), String> {
    replace(&style_path(&app)?, text, expected)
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

fn read(path: &Path) -> Result<String, String> {
    match fs::read_to_string(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(TEMPLATE.into()),
        result => result.map_err(|error| error.to_string()),
    }
}

fn replace(path: &Path, text: &str, expected: &str) -> Result<(), String> {
    if read(path)? != expected {
        return Err("Dein Stilprofil hat sich inzwischen geändert und bleibt, wie es ist.".into());
    }
    fs::write(path, text).map_err(|error| error.to_string())
}

fn style_path<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
    let folder = style_folder(app).map_err(|error| error.to_string())?;
    fs::create_dir_all(&folder).map_err(|error| error.to_string())?;
    Ok(folder.join(FILE_NAME))
}

/// On Windows, settings live in AppData, which is closed to documents.
fn style_folder<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    if cfg!(windows) {
        return Ok(app.path().document_dir()?.join("JustPaper"));
    }
    app.path().app_config_dir()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn lies_where_documents_may_be_opened() {
        let app = tauri::test::mock_app();
        let folder = style_folder(app.handle()).unwrap();
        let closed = app.path().home_dir().unwrap().join("AppData");
        assert!(!folder.starts_with(closed), "{}", folder.display());
    }

    #[test]
    fn keeps_a_profile_that_changed_since_it_was_read() {
        let folder = tempdir().unwrap();
        let path = folder.path().join(FILE_NAME);
        let first = read(&path).unwrap();
        replace(&path, "learned", &first).unwrap();
        assert_eq!(read(&path).unwrap(), "learned");

        fs::write(&path, "written by hand").unwrap();
        assert!(replace(&path, "learned again", "learned").is_err());
        assert_eq!(read(&path).unwrap(), "written by hand");
    }
}
