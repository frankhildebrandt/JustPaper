use std::{
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
};

use tauri::{scope::fs::Scope, AppHandle, Manager, Runtime};
use tauri_plugin_fs::FsExt;

use crate::target::Target;

/// Must match `ATOMIC_TEMP_SUFFIX` in `src/document/atomicWrite.ts`.
const TEMP_SUFFIX: &str = ".justpaper-save";

/**
 * Lets the frontend work with a document the user chose outside the app, such
 * as from the Finder or the terminal.
 */
pub fn grant<R: Runtime>(app: &AppHandle<R>, target: &Target) -> tauri::Result<()> {
    if target.is_folder {
        app.asset_protocol_scope()
            .allow_directory(&target.path, true)?;
        return app.fs_scope().allow_directory(&target.path, true);
    }
    allow_document(&app.fs_scope(), &target.path)
}

/**
 * Extends the access a file dialog gave to one file, so that file can also be
 * saved atomically and watched. Paths the user never chose are refused.
 */
#[tauri::command]
pub fn grant_document_access(app: AppHandle, path: PathBuf) -> Result<(), String> {
    let scope = app.fs_scope();
    if !scope.is_allowed(&path) {
        return Ok(());
    }
    allow_document(&scope, &path).map_err(|error| error.to_string())
}

/**
 * Whether there is certainly no file at `path`; one out of our reach may still
 * be there. Off the main thread, as a drive that is gone can take minutes to
 * answer.
 */
#[tauri::command(async)]
pub fn is_file_missing(path: PathBuf) -> bool {
    fs::metadata(path).is_err_and(|error| error.kind() == ErrorKind::NotFound)
}

/// The file itself, its temporary sibling, and the bare folder path for the
/// watcher. The folder's other files stay out of reach.
fn allow_document(scope: &Scope, path: &Path) -> tauri::Result<()> {
    let mut temp = path.as_os_str().to_owned();
    temp.push(TEMP_SUFFIX);
    scope.allow_file(path)?;
    scope.allow_file(PathBuf::from(temp))?;
    match path.parent() {
        Some(folder) => scope.allow_file(folder),
        None => Ok(()),
    }
}

/// Windows has no hidden dot folders, so `$HOME/**` covers them there anyway.
#[cfg(all(test, unix))]
mod tests {
    use super::*;
    use std::os::unix::fs::PermissionsExt;
    use tempfile::tempdir;

    #[test]
    fn tells_a_missing_file_from_one_out_of_reach() {
        let dir = tempdir().unwrap();
        let folder = dir.path().join("closed");
        let file = folder.join("a.md");
        fs::create_dir(&folder).unwrap();
        assert!(is_file_missing(file.clone()));
        fs::write(&file, "text").unwrap();
        assert!(!is_file_missing(file.clone()));

        fs::set_permissions(&folder, fs::Permissions::from_mode(0o000)).unwrap();
        let is_missing = is_file_missing(file);
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).unwrap();
        assert!(!is_missing);
    }

    #[test]
    fn opens_a_dot_folder_only_for_the_chosen_document() {
        let dir = tempdir().unwrap();
        let home = dir.path().canonicalize().unwrap();
        let folder = home.join(".config/hyprmac");
        fs::create_dir_all(&folder).unwrap();
        let file = folder.join("config.lua");
        let app = tauri::test::mock_app();
        let scope = app.fs_scope_for(&home);
        assert!(scope.is_allowed(home.join("note.md")));
        assert!(!scope.is_allowed(&file));

        allow_document(&scope, &file).unwrap();
        assert!(scope.is_allowed(&file));
        assert!(scope.is_allowed(folder.join("config.lua.justpaper-save")));
        assert!(scope.is_allowed(&folder));
        assert!(!scope.is_allowed(folder.join("secret")));
    }

    trait HomeScope {
        fn fs_scope_for(&self, home: &Path) -> Scope;
    }

    impl<R: Runtime> HomeScope for tauri::App<R> {
        /// The same `$HOME/**` rule that the capability file declares.
        fn fs_scope_for(&self, home: &Path) -> Scope {
            let allow = vec![home.join("**")];
            Scope::new(self, &tauri::utils::config::FsScope::AllowedPaths(allow)).unwrap()
        }
    }
}
