/**
 * Returns whether this install can replace itself: release builds on macOS and
 * Windows, and AppImages on Linux. Package-managed installs (.deb, Arch) and
 * development builds update through their own channel.
 */
#[tauri::command]
pub fn can_self_update() -> bool {
    !cfg!(debug_assertions)
        && supports_self_update(std::env::consts::OS, std::env::var_os("APPIMAGE").is_some())
}

fn supports_self_update(os: &str, running_as_appimage: bool) -> bool {
    match os {
        "macos" | "windows" => true,
        "linux" => running_as_appimage,
        _ => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn desktop_bundles_update_themselves() {
        assert!(supports_self_update("macos", false));
        assert!(supports_self_update("windows", false));
    }

    #[test]
    fn linux_updates_only_as_appimage() {
        assert!(supports_self_update("linux", true));
        assert!(!supports_self_update("linux", false));
    }

    #[test]
    fn unknown_platforms_do_not_update() {
        assert!(!supports_self_update("freebsd", false));
    }
}
