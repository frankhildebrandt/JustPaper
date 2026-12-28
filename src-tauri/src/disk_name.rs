use std::path::{Path, PathBuf};

use tauri::{async_runtime::spawn_blocking, AppHandle};

use crate::access;

/**
 * Returns the paths with each file name in the upper and lower case it has on
 * disk. A watcher reports the case that a program used, which can be another
 * one on macOS and Windows. Paths of files that are gone or out of reach come
 * back as they are.
 */
#[tauri::command]
pub async fn spell_as_on_disk(app: AppHandle, paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut spelled = Vec::with_capacity(paths.len());
    for path in paths {
        let given = path.clone();
        let on_disk = if access::is_file_there(app.clone(), path.clone()).await {
            spawn_blocking(move || spell(&path)).await.ok().flatten()
        } else {
            None
        };
        spelled.push(on_disk.unwrap_or(given));
    }
    spelled
}

/// Only the case is taken over, never the name of the file a link points to.
fn spell(path: &Path) -> Option<PathBuf> {
    let given = path.file_name()?.to_string_lossy().to_lowercase();
    let file = path.canonicalize().ok()?;
    let name = file.file_name()?;
    (name.to_string_lossy().to_lowercase() == given).then(|| path.with_file_name(name))
}

#[cfg(all(test, target_os = "macos"))]
mod tests {
    use super::*;
    use std::fs;
    use std::os::unix::fs::symlink;
    use tempfile::tempdir;

    #[test]
    fn spells_a_name_as_the_disk_does_even_after_a_save_under_the_old_case() {
        let dir = tempdir().unwrap();
        let old = dir.path().join("a.md");
        let new = dir.path().join("A.md");
        let temp = dir.path().join("temp");
        fs::write(&old, "text").unwrap();
        assert_eq!(spell(&new), Some(old.clone()));
        fs::rename(&old, &new).unwrap();
        assert_eq!(spell(&old), Some(new.clone()));
        fs::write(&temp, "more").unwrap();
        fs::rename(&temp, &old).unwrap();
        assert_eq!(spell(&old), Some(new));
    }

    #[test]
    fn leaves_links_and_missing_files_alone() {
        let dir = tempdir().unwrap();
        let link = dir.path().join("link.md");
        fs::write(dir.path().join("target.md"), "text").unwrap();
        symlink("target.md", &link).unwrap();
        assert_eq!(spell(&link), None);
        assert_eq!(spell(&dir.path().join("gone.md")), None);
    }
}
