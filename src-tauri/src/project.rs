use std::{fs::File, io::Read, path::Path};

use ignore::WalkBuilder;
use serde::Serialize;

const SEARCH_LIMIT: usize = 200;
const MAX_FILE_BYTES: usize = 1_000_000;
const MAX_PROJECT_ENTRIES: usize = 50_000;
const MAX_PROJECT_FILES: usize = 10_000;
const MAX_PROJECT_PATH_BYTES: usize = 2_000_000;
const MAX_PROJECT_BYTES: usize = 50_000_000;

#[derive(Serialize)]
pub struct SearchHit {
    path: String,
    line: u32,
    text: String,
}

#[derive(Serialize)]
pub struct ProjectNote {
    path: String,
    content: String,
}

/**
 * Lists project-relative markdown, Typst, and text files under `root`.
 */
#[tauri::command(async)]
pub fn list_project_files(root: String) -> Result<Vec<String>, String> {
    walk_project_files(Path::new(&root), is_note)
}

/**
 * Lists project-relative files that are not notes, such as PDFs.
 */
#[tauri::command(async)]
pub fn list_project_assets(root: String) -> Result<Vec<String>, String> {
    walk_project_files(Path::new(&root), |path| !is_note(path))
}

fn walk_project_files(root: &Path, keep: impl Fn(&Path) -> bool) -> Result<Vec<String>, String> {
    walk_project_files_with_limits(
        root,
        keep,
        MAX_PROJECT_ENTRIES,
        MAX_PROJECT_FILES,
        MAX_PROJECT_PATH_BYTES,
    )
}

fn walk_project_files_with_limits(
    root: &Path,
    keep: impl Fn(&Path) -> bool,
    max_entries: usize,
    max_files: usize,
    max_path_bytes: usize,
) -> Result<Vec<String>, String> {
    let mut files = Vec::new();
    let mut path_bytes = 0usize;
    for (index, entry) in WalkBuilder::new(root).build().enumerate() {
        if index >= max_entries {
            return Err(format!(
                "project contains more than {max_entries} filesystem entries"
            ));
        }
        let entry = entry.map_err(|error| error.to_string())?;
        if !entry.file_type().is_some_and(|kind| kind.is_file()) {
            continue;
        }
        let path = entry.path();
        if !keep(path) {
            continue;
        }
        if let Some(relative) = relative_path(root, path) {
            if files.len() >= max_files {
                return Err(format!(
                    "project contains more than {max_files} matching files"
                ));
            }
            account_bytes(
                &mut path_bytes,
                relative.len(),
                max_path_bytes,
                "project paths",
            )?;
            files.push(relative);
        }
    }
    files.sort();
    Ok(files)
}

/**
 * Searches notes and source files under `root` for a case-insensitive substring.
 */
#[tauri::command(async)]
pub fn search_project(root: String, query: String) -> Result<Vec<SearchHit>, String> {
    if query.trim().is_empty() {
        return Ok(Vec::new());
    }
    let needle = query.to_lowercase();
    let mut hits = Vec::new();
    for note in text_files(Path::new(&root), |_| true, MAX_PROJECT_BYTES)? {
        let ProjectNote { path, content } = note?;
        for (index, line) in content.lines().enumerate() {
            if line.to_lowercase().contains(&needle) {
                hits.push(SearchHit {
                    path: path.clone(),
                    line: u32::try_from(index + 1).unwrap_or(u32::MAX),
                    text: line.to_string(),
                });
                if hits.len() == SEARCH_LIMIT {
                    return Ok(hits);
                }
            }
        }
    }
    Ok(hits)
}

/// Read the notes that links and tags are built from.
#[tauri::command(async)]
pub fn read_project_notes(root: String) -> Result<Vec<ProjectNote>, String> {
    text_files(Path::new(&root), is_note, MAX_PROJECT_BYTES)?.collect()
}

/// Load contents lazily so reaching the search limit stops disk reads.
/// Skip unreadable, binary and oversized files. Exceeding the total budget
/// fails the operation, so callers never mistake a partial index for a full one.
fn text_files(
    root: &Path,
    keep: impl Fn(&Path) -> bool,
    max_bytes: usize,
) -> Result<impl Iterator<Item = Result<ProjectNote, String>> + '_, String> {
    let files = walk_project_files(root, keep)?;
    let mut bytes_read = 0;
    Ok(files.into_iter().filter_map(move |path| {
        let content = read_text(&root.join(&path))?;
        let budget = account_bytes(&mut bytes_read, content.len(), max_bytes, "project text");
        Some(budget.map(|()| ProjectNote { path, content }))
    }))
}

fn read_text(path: &Path) -> Option<String> {
    let file = File::open(path).ok()?;
    if file.metadata().ok()?.len() > MAX_FILE_BYTES as u64 {
        return None;
    }
    // A file can grow between reading its size and its contents.
    let mut content = String::new();
    file.take(MAX_FILE_BYTES as u64 + 1)
        .read_to_string(&mut content)
        .ok()?;
    (content.len() <= MAX_FILE_BYTES && !content.contains('\0')).then_some(content)
}

fn account_bytes(
    total: &mut usize,
    amount: usize,
    max_bytes: usize,
    operation: &str,
) -> Result<(), String> {
    *total = total
        .checked_add(amount)
        .filter(|next| *next <= max_bytes)
        .ok_or_else(|| format!("{operation} exceeds {max_bytes} bytes"))?;
    Ok(())
}

fn is_note(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|ext| {
            ["md", "markdown", "txt", "typ"]
                .iter()
                .any(|candidate| ext.eq_ignore_ascii_case(candidate))
        })
}

fn relative_path(root: &Path, path: &Path) -> Option<String> {
    path.strip_prefix(root)
        .ok()?
        .to_str()
        .map(|relative| relative.replace('\\', "/"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use tempfile::{tempdir, TempDir};

    fn vault() -> TempDir {
        let dir = tempdir().unwrap();
        let root = dir.path();
        fs::create_dir(root.join("sub")).unwrap();
        fs::write(root.join("Hello.MD"), "hello world\r\nsecond").unwrap();
        fs::write(root.join("Paper.typ"), "= Title\n").unwrap();
        fs::write(root.join("sub/Note.txt"), "needle here").unwrap();
        fs::write(root.join("scan.pdf"), "needle\0here").unwrap();
        dir
    }

    #[test]
    fn splits_notes_and_assets_and_skips_hidden_files() {
        let dir = vault();
        fs::write(dir.path().join(".hidden.md"), "private").unwrap();
        fs::write(dir.path().join("Chapter.markdown"), "one").unwrap();
        let root = dir.path().to_str().unwrap();
        assert_eq!(
            list_project_files(root.into()).unwrap(),
            ["Chapter.markdown", "Hello.MD", "Paper.typ", "sub/Note.txt"]
        );
        assert_eq!(list_project_assets(root.into()).unwrap(), ["scan.pdf"]);
    }

    #[test]
    fn searches_in_path_and_line_order_and_stops_at_the_hit_limit() {
        let dir = vault();
        fs::write(dir.path().join("Paper.typ"), "first\r\nNeedle here\r\n").unwrap();
        fs::write(dir.path().join("z.md"), "needle\n".repeat(SEARCH_LIMIT)).unwrap();
        let hits = search_project(dir.path().to_str().unwrap().into(), "NEEDLE".into()).unwrap();
        assert_eq!(hits.len(), SEARCH_LIMIT);
        assert_eq!(hits[0].path, "Paper.typ");
        assert_eq!(hits[0].line, 2);
        assert_eq!(hits[0].text, "Needle here");
        assert_eq!(hits[1].path, "sub/Note.txt");
        assert_eq!(hits.last().unwrap().line as usize, SEARCH_LIMIT - 2);
    }

    #[test]
    fn searches_source_files_but_indexes_only_notes() {
        let dir = vault();
        fs::write(dir.path().join("config.lua"), "local needle = 1").unwrap();
        let root = dir.path().to_str().unwrap();
        let hits = search_project(root.into(), "needle".into()).unwrap();
        let paths: Vec<_> = hits.iter().map(|hit| hit.path.as_str()).collect();
        assert_eq!(paths, ["config.lua", "sub/Note.txt"]);
        assert_eq!(read_project_notes(root.into()).unwrap().len(), 3);
    }

    #[test]
    fn applies_entry_file_and_path_budgets_independently() {
        let dir = vault();
        let root = dir.path();
        let max = usize::MAX;
        assert!(walk_project_files_with_limits(root, |_| false, 1, max, max).is_err());
        assert!(walk_project_files_with_limits(root, is_note, max, 2, max).is_err());
        assert!(walk_project_files_with_limits(root, is_note, max, 3, 10).is_err());
    }

    #[test]
    fn search_and_index_skip_oversized_and_non_utf8_notes() {
        let dir = vault();
        let root = dir.path();
        fs::write(
            root.join("huge.md"),
            "needle".repeat(MAX_FILE_BYTES / 6 + 1),
        )
        .unwrap();
        fs::write(root.join("bad.txt"), b"needle\xff").unwrap();
        let root = root.to_str().unwrap();
        let notes = read_project_notes(root.into()).unwrap();
        assert_eq!(notes.len(), 3);
        assert_eq!(notes[2].content, "needle here");
        let hits = search_project(root.into(), "needle".into()).unwrap();
        assert_eq!(hits.len(), 1);
        assert_eq!(hits[0].path, notes[2].path);
    }

    #[test]
    fn accepts_the_exact_content_budget_then_fails_on_the_next_note() {
        let dir = vault();
        let mut notes = text_files(dir.path(), is_note, "hello world\r\nsecond".len()).unwrap();
        assert_eq!(notes.next().unwrap().unwrap().path, "Hello.MD");
        assert!(notes.next().unwrap().is_err());
    }
}
