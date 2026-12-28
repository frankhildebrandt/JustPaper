use std::{
    fmt::{self, Display, Formatter},
    path::{Component, Path, PathBuf},
};

use serde::Serialize;

/// A file or folder that a window should show.
#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    pub path: PathBuf,
    /// 1-based line for the caret.
    pub line: Option<u32>,
    pub is_folder: bool,
}

impl Target {
    pub fn new(path: PathBuf, line: Option<u32>) -> Self {
        let is_folder = path.is_dir();
        Self {
            path,
            line,
            is_folder,
        }
    }

    /**
     * Reads `path`, `path:line`, or `~/path` relative to `base`. A missing file
     * is created empty when its folder exists, so `justpaper new.md` just works.
     */
    pub fn resolve(text: &str, base: &Path) -> Result<Self, String> {
        let path = absolute(text, base);
        if path.exists() {
            return Ok(Self::new(path, None));
        }
        if let Some((file, line)) = split_line(text) {
            let path = absolute(file, base);
            if path.is_file() {
                return Ok(Self::new(path, Some(line)));
            }
        }
        std::fs::File::create_new(&path).map_err(|error| format!("{}: {error}", path.display()))?;
        Ok(Self::new(path, None))
    }
}

/// The text that `resolve` reads back as the same target.
impl Display for Target {
    fn fmt(&self, formatter: &mut Formatter<'_>) -> fmt::Result {
        write!(formatter, "{}", self.path.display())?;
        match self.line {
            Some(line) => write!(formatter, ":{line}"),
            None => Ok(()),
        }
    }
}

fn split_line(text: &str) -> Option<(&str, u32)> {
    let (file, line) = text.rsplit_once(':')?;
    Some((file, line.parse().ok()?))
}

fn absolute(text: &str, base: &Path) -> PathBuf {
    let path = match text.strip_prefix("~/") {
        Some(rest) => std::env::home_dir().unwrap_or_default().join(rest),
        None => base.join(text),
    };
    without_parent_steps(&path)
}

/// Resolve `..` in the folder but keep the last segment, so a linked dotfile
/// is opened by its own name and the link survives saving.
fn without_parent_steps(path: &Path) -> PathBuf {
    if !path.components().any(|part| part == Component::ParentDir) {
        return path.components().collect();
    }
    let folder = path.parent().and_then(|parent| parent.canonicalize().ok());
    match (folder, path.file_name()) {
        (Some(folder), Some(name)) => folder.join(name),
        _ => path.canonicalize().unwrap_or_else(|_| path.to_path_buf()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::tempdir;

    #[test]
    fn reads_files_folders_and_line_numbers_relative_to_the_shell() {
        let dir = tempdir().unwrap();
        let base = dir.path().canonicalize().unwrap();
        fs::create_dir(base.join("sub")).unwrap();
        fs::write(base.join("a.lua"), "").unwrap();
        let read = |text: &str| Target::resolve(text, &base).unwrap();
        assert_eq!(read("./a.lua"), Target::new(base.join("a.lua"), None));
        assert_eq!(read("a.lua:12"), Target::new(base.join("a.lua"), Some(12)));
        assert_eq!(read("sub/../a.lua").path, base.join("a.lua"));
        assert!(read("sub").is_folder);
    }

    #[test]
    fn creates_a_missing_file_only_in_an_existing_folder() {
        let dir = tempdir().unwrap();
        let target = Target::resolve("new.md", dir.path()).unwrap();
        assert_eq!(fs::read(&target.path).unwrap(), b"");
        assert!(Target::resolve("missing/new.md", dir.path()).is_err());
    }

    /// Windows does not allow a colon in file names.
    #[cfg(unix)]
    #[test]
    fn prefers_a_file_whose_name_looks_like_a_line_number() {
        let dir = tempdir().unwrap();
        let file = dir.path().join("b:3");
        fs::write(&file, "").unwrap();
        let target = Target::resolve("b:3", dir.path()).unwrap();
        assert_eq!(target, Target::new(file, None));
    }

    #[cfg(unix)]
    #[test]
    fn keeps_the_name_of_a_linked_dotfile() {
        let dir = tempdir().unwrap();
        let base = dir.path().canonicalize().unwrap();
        fs::create_dir(base.join("sub")).unwrap();
        fs::write(base.join("real"), "").unwrap();
        std::os::unix::fs::symlink(base.join("real"), base.join("link")).unwrap();
        let target = Target::resolve("sub/../link", &base).unwrap();
        assert_eq!(target.path, base.join("link"));
    }
}
