use std::{
    fs, io,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Runtime};

use super::documents;

const FOLDER: &str = "Anweisungen";

/// Reads the user's own instruction for the command called `title`; empty if there is none.
#[tauri::command]
pub fn read_instruction(app: AppHandle, title: &str) -> Result<String, String> {
    documents::read(&path_of(&app, title)?, "")
}

/// Shows the instruction in a window of its own, at first with the `built_in` text.
#[tauri::command]
pub async fn open_instruction(
    app: AppHandle,
    title: String,
    built_in: String,
) -> Result<(), String> {
    let path = path_of(&app, &title)?;
    fill(&path, &built_in)?;
    documents::show(&app, path)
}

/// Deletes the user's own instruction, so the built-in one applies again.
#[tauri::command]
pub fn reset_instruction(app: AppHandle, title: &str) -> Result<(), String> {
    delete(&path_of(&app, title)?)
}

fn fill(path: &Path, built_in: &str) -> Result<(), String> {
    if documents::read(path, "")?.trim().is_empty() {
        documents::write(path, built_in)?;
    }
    Ok(())
}

fn delete(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(()),
    }
}

/// Takes only words for a title, so no path leads out of the folder.
fn path_of<R: Runtime>(app: &AppHandle<R>, title: &str) -> Result<PathBuf, String> {
    if title.trim().is_empty() || !title.chars().all(|c| c.is_alphabetic() || c == ' ') {
        return Err(format!("Eine Anweisung „{title}“ gibt es nicht."));
    }
    documents::path_of(app, &format!("{FOLDER}/{title}.md"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn starts_with_the_built_in_text_and_keeps_what_the_user_wrote() {
        let folder = tempdir().unwrap();
        let path = folder.path().join("Anweisungen/Stil lernen.md");
        let read = || documents::read(&path, "").unwrap();
        assert_eq!(read(), "");
        fill(&path, "built in").unwrap();
        assert_eq!(read(), "built in");
        fs::write(&path, "my own").unwrap();
        fill(&path, "built in").unwrap();
        assert_eq!(read(), "my own");
        fs::write(&path, " \n").unwrap();
        fill(&path, "built in").unwrap();
        assert_eq!(read(), "built in");

        delete(&path).unwrap();
        assert_eq!(read(), "");
        delete(&path).unwrap();
    }

    #[test]
    fn lies_in_a_folder_that_no_title_leaves() {
        let app = tauri::test::mock_app();
        let path = path_of(app.handle(), "Stelle verbessern").unwrap();
        assert!(path.ends_with("Anweisungen/Stelle verbessern.md"));
        for title in ["", " ", "../Mein Stil", "a/b", "a\\b", "a.md", "C:a"] {
            assert!(path_of(app.handle(), title).is_err(), "{title}");
        }
    }
}
