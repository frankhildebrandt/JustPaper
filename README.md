# JustPaper

A text editor on a sheet of paper, made for writing speeches, lyrics, and books by hand. It also opens Typst, configuration, and source files. No cloud and no file tree.

Open a single file, or a folder as a project. The text keeps its size and a readable width in every window, from a quarter tile to full screen. Autosave keeps the current file on disk.

| macOS | Windows, Linux | |
| --- | --- | --- |
| **⇧⌘P** | **Ctrl+Shift+P** | every command |
| **⌘P** / **⇧⌘F** | **Ctrl+P** / **Ctrl+Shift+F** | find a file / search the project; **⌘↩** opens the hit in a new window |
| **⌘F** | **Ctrl+F** | find and replace |
| **⌘K** | **Ctrl+K** | jump to a chapter; shows the words of each |
| **⇧⌘T** | **Ctrl+Shift+T** | typewriter: the line you write stays in the middle |
| **⇧⌘N** | **Ctrl+Shift+N** | new window |
| **⇧⌘R** / **⇧⌘M** | **Ctrl+Shift+R** / **Ctrl+Shift+M** | reading mode / raw source |

The **Schreiben** menu keeps only the current line, sentence, paragraph, or chapter in focus. It also turns on help in the text:

- spelling and grammar, checked by the operating system while you type
- filler words, repeated words, and long sentences (German and English)
- syllables per line, for lyrics and verse

The status line counts words and estimates the speaking time, for the selection as well.

Markdown and Typst are styled while you write, and `[[wikilinks]]` are followed with **⌘↩**. Source files get line numbers and highlighting.

## Terminal and other apps

```bash
justpaper ~/.config/hyprmac/config.lua:12   # file, optionally with a line
justpaper ~/notes                           # folder as a project
```

Homebrew links the command. With another install on macOS, link it yourself:

```bash
ln -s /Applications/JustPaper.app/Contents/MacOS/justpaper /usr/local/bin/justpaper
```

On macOS and Linux a running JustPaper also answers newline-delimited JSON-RPC on the private socket `~/.justpaper/control.sock`, the protocol of the HyprMac tools. [`HyprTools.json`](src-tauri/HyprTools.json) lists the commands: `paper.status`, `paper.open`, `paper.new`, and `paper.show`.

## Install

Release binaries are published for **macOS** (Apple Silicon), **Windows**, **Ubuntu** (`.deb`), and generic Linux (**AppImage**, also the Arch path).

The macOS, Windows, and AppImage builds update themselves: JustPaper checks for a signed release a few seconds after launch and every six hours, then asks before installing. Under **Settings → Updates** (**⌘,** / **Ctrl+,**) you can turn the checks off, check by hand, or let updates download in the background and install when you quit. `.deb` and Arch installs update through their package manager.

### macOS (Homebrew Cask)

```bash
brew tap frankhildebrandt/justpaper
brew install --cask justpaper
```

Or download the `.dmg` from [Releases](https://github.com/frankhildebrandt/JustPaper/releases). macOS builds are signed with Developer ID and notarized.

### Ubuntu

Download the `.deb` from [Releases](https://github.com/frankhildebrandt/JustPaper/releases) and install it:

```bash
sudo apt install ./justpaper_*_amd64.deb
```

### Arch Linux

A source package lives in [`packaging/arch`](packaging/arch):

```bash
cd packaging/arch
makepkg -si
```

You can also run the **AppImage** from Releases.

### Windows

Download the NSIS installer (`*-setup.exe`) from [Releases](https://github.com/frankhildebrandt/JustPaper/releases).

### From source

Use [Node.js](https://nodejs.org/) 26 LTS, stable [Rust](https://rustup.rs/), and on Linux the WebKitGTK 4.1 development packages.

```bash
npm ci
npm test
npm run build
cargo test --locked --manifest-path src-tauri/Cargo.toml
npm run tauri dev      # development
npm run tauri build    # platform bundle
```

On macOS, `make install` builds the app and copies it to `/Applications`.

## License

Copyright (C) 2026 Frank Hildebrandt.

JustPaper is **AGPLv3**. Bundled libraries are compatible (MIT, Apache-2.0, Unlicense, SIL OFL-1.1 for Courier Prime). See [LICENSE](LICENSE).
