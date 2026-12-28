use std::path::Path;

use tauri::AppHandle;

use super::documents;

/// An ordinary document, so the user can read, change, and empty it.
const FILE_NAME: &str = "Mein Stil.md";

const TEMPLATE: &str =
    "# Mein Stil\n\nHier steht, was die KI über dein Schreiben weiß. Ändere es, wie du magst.\n";

#[tauri::command]
pub fn read_style(app: AppHandle) -> Result<String, String> {
    read(&documents::path_of(&app, FILE_NAME)?)
}

/// Replaces the style profile, unless it is no longer the `expected` one.
#[tauri::command]
pub fn write_style(app: AppHandle, text: &str, expected: &str) -> Result<(), String> {
    replace(&documents::path_of(&app, FILE_NAME)?, text, expected)
}

/// Shows the style profile in a window of its own.
#[tauri::command]
pub async fn open_style(app: AppHandle) -> Result<(), String> {
    let path = documents::path_of(&app, FILE_NAME)?;
    if !path.exists() {
        documents::write(&path, TEMPLATE)?;
    }
    documents::show(&app, path)
}

fn read(path: &Path) -> Result<String, String> {
    documents::read(path, TEMPLATE)
}

fn replace(path: &Path, text: &str, expected: &str) -> Result<(), String> {
    if read(path)? != expected {
        return Err("Dein Stilprofil hat sich inzwischen geändert und bleibt, wie es ist.".into());
    }
    documents::write(path, text)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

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
