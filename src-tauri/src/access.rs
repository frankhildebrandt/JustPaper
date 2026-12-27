use std::{
    fs,
    io::ErrorKind,
    path::{Component, Path, PathBuf},
};

use tauri::{async_runtime::spawn_blocking, scope::fs::Scope, AppHandle, Manager, Runtime};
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
 * Whether there is no file at `path`; fails when nobody can tell. The system is
 * asked on a thread of its own, as a drive that is gone can take minutes.
 */
#[tauri::command]
pub async fn is_file_missing(app: AppHandle, path: PathBuf) -> Result<bool, String> {
    let home = app.path().home_dir().map_err(|error| error.to_string())?;
    let scope = app.fs_scope();
    spawn_blocking(move || is_missing(&scope, &home, &path))
        .await
        .map_err(|error| error.to_string())?
}

fn is_missing(scope: &Scope, home: &Path, path: &Path) -> Result<bool, String> {
    if !is_within_reach(scope, home, path) {
        return Err("not a document of this app".into());
    }
    match fs::metadata(path) {
        Ok(_) => Ok(false),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(true),
        Err(error) => Err(error.to_string()),
    }
}

/// The capability file opens the home folder, `scope` holds what the user chose
/// besides. The folder stands in for a link whose target is gone.
fn is_within_reach(scope: &Scope, home: &Path, path: &Path) -> bool {
    let is_plain =
        path.is_absolute() && !path.components().any(|part| part == Component::ParentDir);
    let is_chosen =
        || scope.is_allowed(path) || path.parent().is_some_and(|folder| scope.is_allowed(folder));
    is_plain && (path.starts_with(home) || is_chosen())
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
    use std::os::unix::fs::{symlink, PermissionsExt};
    use tempfile::tempdir;

    #[test]
    fn tells_a_missing_file_from_one_out_of_reach() {
        let dir = tempdir().unwrap();
        let folder = dir.path().join("closed");
        let file = folder.join("a.md");
        fs::create_dir(&folder).unwrap();
        let scope = empty_scope();
        let look = || is_missing(&scope, dir.path(), &file);
        assert_eq!(look(), Ok(true));
        fs::write(&file, "text").unwrap();
        assert_eq!(look(), Ok(false));

        fs::set_permissions(&folder, fs::Permissions::from_mode(0o000)).unwrap();
        let closed = look();
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).unwrap();
        assert!(closed.is_err());
    }

    #[test]
    fn tells_nothing_about_files_the_user_never_chose() {
        let dir = tempdir().unwrap();
        let home = dir.path().join("home");
        let file = dir.path().join("elsewhere/a.md");
        let scope = empty_scope();
        assert!(is_missing(&scope, &home, &file).is_err());
        assert!(is_missing(&scope, &home, &home.join("../elsewhere/a.md")).is_err());
        assert!(is_missing(&scope, &home, Path::new("a.md")).is_err());

        allow_document(&scope, &file).unwrap();
        assert_eq!(is_missing(&scope, &home, &file), Ok(true));
    }

    #[test]
    fn misses_the_deleted_target_of_a_link() {
        let dir = tempdir().unwrap();
        let folder = dir.path().canonicalize().unwrap();
        let home = folder.join("home");
        let target = folder.join("target.md");
        for (name, points_to) in [
            ("absolute.md", target.as_path()),
            ("relative.md", Path::new("target.md")),
        ] {
            let link = folder.join(name);
            fs::write(&target, "text").unwrap();
            symlink(points_to, &link).unwrap();
            let scope = empty_scope();
            allow_document(&scope, &link).unwrap();
            assert_eq!(is_missing(&scope, &home, &link), Ok(false));
            fs::remove_file(&target).unwrap();
            assert_eq!(is_missing(&scope, &home, &link), Ok(true));
        }
    }

    fn empty_scope() -> Scope {
        Scope::new(
            &tauri::test::mock_app(),
            &tauri::utils::config::FsScope::default(),
        )
        .unwrap()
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
