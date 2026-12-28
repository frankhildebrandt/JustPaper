use std::{
    fs, io,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Manager, Runtime};

use crate::{target::Target, windows};

/// Where the ordinary document `name` lies that the user shares with the AI.
pub fn path_of<R: Runtime>(app: &AppHandle<R>, name: &str) -> Result<PathBuf, String> {
    let folder = folder(app).map_err(|error| error.to_string())?;
    Ok(folder.join(name))
}

/// Reads a document, or returns `template` as long as there is none.
pub fn read(path: &Path, template: &str) -> Result<String, String> {
    match fs::read_to_string(path) {
        Err(error) if error.kind() == io::ErrorKind::NotFound => Ok(template.into()),
        result => result.map_err(|error| error.to_string()),
    }
}

pub fn write(path: &Path, text: &str) -> Result<(), String> {
    path.parent()
        .map_or(Ok(()), fs::create_dir_all)
        .and_then(|()| fs::write(path, text))
        .map_err(|error| error.to_string())
}

/// Shows a document in a window of its own.
pub fn show(app: &AppHandle, path: PathBuf) -> Result<(), String> {
    windows::open(app, Target::new(path, None)).map_err(|error| error.to_string())
}

/// On Windows, settings live in AppData, which is closed to documents.
fn folder<R: Runtime>(app: &AppHandle<R>) -> tauri::Result<PathBuf> {
    if cfg!(windows) {
        return Ok(app.path().document_dir()?.join("JustPaper"));
    }
    app.path().app_config_dir()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn lie_where_documents_may_be_opened() {
        let app = tauri::test::mock_app();
        let folder = folder(app.handle()).unwrap();
        let closed = app.path().home_dir().unwrap().join("AppData");
        assert!(!folder.starts_with(closed), "{}", folder.display());
    }
}
