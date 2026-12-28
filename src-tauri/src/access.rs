use std::{
    fs::File,
    path::{Path, PathBuf},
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
 * Whether a file is seen at `path`. The system is asked on a thread of its own,
 * as a drive that is gone can take minutes.
 */
#[tauri::command]
pub async fn is_file_there(app: AppHandle, path: PathBuf) -> bool {
    let home = app.path().home_dir().ok();
    let scope = app.fs_scope();
    spawn_blocking(move || is_there(&scope, home.as_deref(), &path))
        .await
        .unwrap_or(false)
}

/**
 * The path that the file from `path`, known by its device and inode, has in the
 * same folder now, if that is another one. While something is still at `path`,
 * only the upper and lower case of its name on disk can differ. Files out of
 * reach are not told. Windows has no such numbers.
 */
#[cfg(unix)]
#[tauri::command]
pub async fn find_document(app: AppHandle, path: PathBuf, dev: u64, ino: u64) -> Option<PathBuf> {
    let home = app.path().home_dir().ok();
    let scope = app.fs_scope();
    spawn_blocking(move || find(&scope, home.as_deref(), &path, (dev, ino)))
        .await
        .ok()
        .flatten()
}

/**
 * Returns once the system lets the app use the file or folder at `path`, or
 * refuses to. macOS asks the user when a protected folder is first opened and
 * holds the caller until the answer, so this happens on a thread of its own,
 * before the file plugin does the same on the main thread. The result is left
 * for that access to report.
 */
#[tauri::command]
pub async fn wait_for_access(app: AppHandle, path: PathBuf) {
    let home = app.path().home_dir().ok();
    let scope = app.fs_scope();
    let _ = spawn_blocking(move || open(&scope, home.as_deref(), &path)).await;
}

/// Looking at a file does not make macOS ask, only opening or renaming it does.
fn open(scope: &Scope, home: Option<&Path>, path: &Path) -> Option<File> {
    File::open(within_reach(scope, home, path)?).ok()
}

fn is_there(scope: &Scope, home: Option<&Path>, path: &Path) -> bool {
    within_reach(scope, home, path).is_some_and(|file| file.is_file())
}

#[cfg(unix)]
fn find(scope: &Scope, home: Option<&Path>, path: &Path, id: (u64, u64)) -> Option<PathBuf> {
    use std::os::unix::fs::MetadataExt;
    let is_document = |file: &PathBuf| {
        file.symlink_metadata()
            .is_ok_and(|info| (info.dev(), info.ino()) == id)
    };
    let found = match path.canonicalize() {
        Ok(file) => Some(path.with_file_name(file.file_name()?)).filter(is_document),
        Err(_) => path
            .parent()?
            .read_dir()
            .ok()?
            .flatten()
            .map(|entry| entry.path())
            .find(is_document),
    };
    found.filter(|file| file != path && is_there(scope, home, file))
}

/// Like the plugin when it opens a file, this follows links before it compares.
/// The whole home folder is within reach, though: the capability file opens it
/// too, but its exceptions are not repeated here.
fn within_reach(scope: &Scope, home: Option<&Path>, path: &Path) -> Option<PathBuf> {
    let target = path.canonicalize().ok()?;
    let is_at_home = || {
        home.and_then(|home| home.canonicalize().ok())
            .is_some_and(|home| target.starts_with(home))
    };
    let is_allowed = path.is_absolute() && (is_at_home() || scope.is_allowed(&target));
    is_allowed.then_some(target)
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
    use std::fs;
    use std::os::unix::fs::{symlink, MetadataExt, PermissionsExt};
    use tempfile::tempdir;

    #[test]
    fn sees_only_files_and_only_what_the_system_shows() {
        let dir = tempdir().unwrap();
        let folder = dir.path().join("closed");
        let file = folder.join("a.md");
        fs::create_dir(&folder).unwrap();
        let scope = empty_scope();
        let look = |path: &Path| is_there(&scope, Some(dir.path()), path);
        assert!(!look(&file));
        assert!(!look(&folder));
        fs::write(&file, "text").unwrap();
        assert!(look(&file));

        fs::set_permissions(&folder, fs::Permissions::from_mode(0o000)).unwrap();
        let closed = look(&file);
        fs::set_permissions(&folder, fs::Permissions::from_mode(0o700)).unwrap();
        assert!(!closed);
    }

    #[test]
    fn tells_nothing_about_files_the_user_never_chose() {
        let dir = tempdir().unwrap();
        let home = dir.path().join("home");
        let file = dir.path().join("a.md");
        fs::create_dir(&home).unwrap();
        fs::write(&file, "text").unwrap();
        let scope = empty_scope();
        assert!(!is_there(&scope, Some(&home), &file));
        assert!(!is_there(&scope, Some(&home), &home.join("../a.md")));
        assert!(!is_there(&scope, Some(&home), Path::new("Cargo.toml")));

        allow_document(&scope, &file).unwrap();
        assert!(is_there(&scope, Some(&home), &file));
    }

    #[test]
    fn opens_only_files_and_folders_within_reach() {
        let dir = tempdir().unwrap();
        let home = dir.path().join("home");
        let folder = dir.path().join("folder");
        let file = folder.join("a.md");
        fs::create_dir(&home).unwrap();
        fs::create_dir(&folder).unwrap();
        fs::write(&file, "text").unwrap();
        let scope = empty_scope();
        let opens = |path: &Path| open(&scope, Some(&home), path).is_some();
        assert!(opens(&home));
        assert!(!opens(&home.join("missing.md")));
        assert!(!opens(&home.join("../folder/a.md")));
        assert!(!opens(&file));
        assert!(!opens(&folder));

        allow_document(&scope, &file).unwrap();
        assert!(opens(&file));
        assert!(opens(&folder));
    }

    #[test]
    fn sees_a_chosen_file_through_a_link_until_its_target_is_deleted() {
        let dir = tempdir().unwrap();
        let target = dir.path().join("target.md");
        for (name, points_to) in [
            ("absolute.md", target.as_path()),
            ("relative.md", Path::new("target.md")),
        ] {
            let link = dir.path().join(name);
            fs::write(&target, "text").unwrap();
            symlink(points_to, &link).unwrap();
            let scope = empty_scope();
            allow_document(&scope, &link).unwrap();
            assert!(is_there(&scope, None, &link));
            fs::remove_file(&target).unwrap();
            assert!(!is_there(&scope, None, &link));
        }
    }

    #[test]
    fn finds_a_renamed_file_in_its_folder_only() {
        let dir = tempdir().unwrap();
        let [old, new, other, folder] =
            ["a.md", "b.md", "other.md", "folder"].map(|name| dir.path().join(name));
        fs::write(&old, "text").unwrap();
        fs::write(&other, "text").unwrap();
        fs::create_dir(&folder).unwrap();
        let id = id_of(&old);
        let scope = empty_scope();
        let look = |path: &Path| find(&scope, Some(dir.path()), path, id);
        assert_eq!(look(&old), None);

        fs::rename(&old, &new).unwrap();
        assert_eq!(look(&old), Some(new.clone()));
        assert_eq!(find(&scope, None, &old, id), None);
        allow_document(&scope, &old).unwrap();
        assert_eq!(find(&scope, None, &old, id), None);

        fs::write(&old, "saved by another program").unwrap();
        assert_eq!(look(&old), None);
        fs::remove_file(&old).unwrap();
        fs::rename(&new, folder.join("a.md")).unwrap();
        assert_eq!(look(&old), None);
    }

    #[cfg(target_os = "macos")]
    #[test]
    fn finds_the_case_a_name_has_on_disk() {
        let dir = tempdir().unwrap();
        let [old, new, temp] = ["a.md", "A.md", "temp"].map(|name| dir.path().join(name));
        fs::write(&old, "text").unwrap();
        fs::rename(&old, &new).unwrap();
        fs::write(&temp, "saved under the old name").unwrap();
        fs::rename(&temp, &old).unwrap();
        let id = id_of(&new);
        let look = |path: &Path| find(&empty_scope(), Some(dir.path()), path, id);
        assert_eq!(look(&old), Some(new.clone()));
        assert_eq!(look(&new), None);
    }

    fn id_of(file: &Path) -> (u64, u64) {
        let info = file.metadata().unwrap();
        (info.dev(), info.ino())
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
