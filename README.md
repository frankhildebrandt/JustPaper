# JustPaper

A text editor on a sheet of paper, made for writing speeches, lyrics, and books by hand. It also opens Typst, configuration, and source files. No file tree, and your texts stay on your computer unless you ask the optional AI.

Open a single file, or a folder as a project. The text keeps its size and a readable width in every window, from a quarter tile to full screen. Autosave keeps the current file on disk.

| macOS | Windows, Linux | |
| --- | --- | --- |
| **⇧⌘P** | **Ctrl+Shift+P** | every command |
| **⌘P** / **⇧⌘F** | **Ctrl+P** / **Ctrl+Shift+F** | find a file / search the project; **⌘↩** opens the hit in a new window |
| **⌘F** | **Ctrl+F** | find and replace |
| **⌘K** | **Ctrl+K** | jump to a chapter; shows the words of each |
| **⇧⌘T** | **Ctrl+Shift+T** | typewriter: the line you write stays in the middle |
| **⇧⌘D** | **Ctrl+Shift+D** | find rhymes |
| **⇧⌘Y** | **Ctrl+Shift+Y** | find synonyms |
| **⇧⌘E** / **⇧⌘B** | **Ctrl+Shift+E** / **Ctrl+Shift+B** | improve a passage / check its facts with the AI |
| **⇧⌘↩** | **Ctrl+Shift+Enter** | let the AI suggest how the text could go on |
| **⇧⌘N** | **Ctrl+Shift+N** | new window |
| **⇧⌘R** / **⇧⌘M** | **Ctrl+Shift+R** / **Ctrl+Shift+M** | reading mode / raw source |

The **Schreiben** menu keeps only the current line, sentence, paragraph, or chapter in focus. It also turns on help in the text:

- spelling and grammar, checked by the operating system. macOS checks the text on the screen, and more of it as you scroll, offline; right-click a marked word or press **⌥↩** at the caret for corrections, to teach the system a word, or to ignore it. On Windows and Linux the web view marks what you type
- filler words, repeated words, and long sentences (German and English)
- syllables per line, for lyrics and verse
- rhymes in color: the words of a stanza that rhyme share one, at the end of the lines and inside of them, paler for rough rhymes (German and English)

**Schreiben → Reime finden …** lists German and English rhymes for the word at the caret, or on a new line for the last word of the line above. It goes by sound and works offline: below the text you see pure rhymes, rhymes over several syllables, rough ones, and words that only share the vowels. Select up to four words to rhyme with all of them. The words of the line you are writing stand ready as well, for rhymes inside of it. The arrow keys walk through the list, and **↩** puts the rhyme into the text.

**Schreiben → Synonyme finden …** lists other words for the one at the caret or for a selected phrase, in German and English, offline and in the same place below the text. The words are grouped by meaning, with notes such as "ugs." or "geh." beside them. Inflected words work as well: for "Häuser" you see the synonyms of "Haus". JustPaper inserts the word as it is in the dictionary, with a capital at the start of a sentence, and leaves the ending to you.

Rhymes and synonyms leave out vulgar words and insults unless you turn on **Settings → Schreiben → Derbe Wörter anbieten**; slurs for origin, skin color, faith, disability, or sexuality are never offered.

For a first draft, **Schreiben → Entwurf ohne Löschen** only lets you move forward: deleting, cutting, and undo leave the text alone, and typing over a selection writes behind it. It belongs to the open window and is off after every start. Under **Settings → Schreiben** you can set a daily goal; the status line then counts the words you typed today. Pasted and suggested text does not count, and only Backspace and Delete take words back, at most one per key, so revising never costs you the day.

The status line counts words and estimates the speaking time, for the selection as well.

## An editor at your side

The **Lektorat** menu asks an AI about your text. It suggests and explains; the text changes only when you pick something. **↑** and **↓** walk through the answer, **↩** picks, **Esc** closes.

- **Stelle verbessern** offers up to three versions of a passage in your own voice, for speeches, lyrics, and prose.
- **Fortsetzung vorschlagen** offers up to three short ways to go on at the caret, each in another direction: a few sentences, or lines that take up the rhyme scheme and rhythm of the stanza. Where a fact is missing, the AI is told to leave a gap such as `[Zahl]` instead of inventing one.
- **In Reime bringen …** offers up to three rhyming versions of a passage.
  - A short form asks first for a topic if you like, the rhyme scheme (automatic, a usual one such as ABAB, or up to 16 letters of your own, where AB goes on as ABAB), inner rhymes, how many syllables rhyme, and the purity: only pure rhymes (**Nur reine**), rough ones too (**Auch unreine**), or also words that only share the vowels (**Auch Vokalreime**). It remembers your choices, except for the topic.
  - JustPaper itself then colors the rhymes it finds in each version and counts the syllables per line, offline. A rhyme without a color need not be a bad one: rare words may be missing in the word lists.
- **Fakten prüfen** and **Quellen suchen** search the web on demand. JustPaper drops every source that the search did not really return, and calls a claim unclear if none is left. Pick a source to add it as a footnote.
- **Aus diesem Text meinen Stil lernen** keeps what it learns in a Markdown file, *Mein Stil*, which you can read, change, and empty with **Stilprofil öffnen**. The suggestions you take or reject are noted there as well.

### What goes to OpenAI

Your text is sent only when you ask for it with one of these commands:

| Command | Your text | Style profile |
| --- | --- | --- |
| **Stelle verbessern** | the selection, or the paragraph at the caret; at most 6,000 characters | yes |
| **Fortsetzung vorschlagen** | the text around the caret, or around the end of the selection; at most 6,000 characters in front of it and 1,000 behind | yes |
| **In Reime bringen …** | the selection, or the paragraph at the caret, or on a blank line the one above; at most 6,000 characters, with the topic and the choices from the form | yes |
| **Fakten prüfen**, **Quellen suchen** | the selection, or the paragraph at the caret; at most 6,000 characters | no |
| **Aus diesem Text meinen Stil lernen** | the selection, or else the whole text; at most 60,000 characters | yes |

The instruction for the command always goes along, your own version as well. If a passage is too long, JustPaper sends nothing and asks you to select less.

### Your own instructions

You can rewrite what each command asks for, under **Settings → KI → Anweisungen**. **Bearbeiten** opens the German instruction as a Markdown file, and **Zurücksetzen** brings the built-in one back. Your own version may have up to 6,000 characters and gets no improvements from later versions of JustPaper. The rules that keep answers readable and sources checked stay fixed.

### Account and model

The AI is off until you choose an account under **Settings → KI**: your ChatGPT plan or an OpenAI API key. Both need [Codex](https://github.com/openai/codex) (`brew install codex`); 0.147.0 is the oldest version tested so far. JustPaper gives Codex a folder of its own, so your Codex settings and sign-in stay untouched, and turns off its access to the shell, files, and connected apps.

Once you are signed in, you can pick the model and how long it thinks. More thought takes longer and counts more against the usage limit of your plan or your API credit. **Automatisch** leaves both to Codex and JustPaper.

## Files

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

Release binaries are published for **macOS** (Apple Silicon), **Windows**, **Ubuntu** (`.deb`), **Fedora** (`.rpm`), and other Linux systems (**AppImage**). For Arch there is a source package.

The macOS, Windows, and AppImage builds update themselves: JustPaper checks for a signed release a few seconds after launch and every six hours, then asks before installing. Under **Settings → Updates** (**⌘,** / **Ctrl+,**) you can turn the checks off, check by hand, or let updates download in the background and install when you quit. The `.deb`, `.rpm`, and Arch packages do not look for updates; install the new version the same way as the first one.

### macOS (Homebrew Cask)

```bash
brew install --cask frankhildebrandt/justpaper/justpaper
```

Or download the `.dmg` from [Releases](https://github.com/frankhildebrandt/JustPaper/releases). macOS builds are signed with Developer ID and notarized.

### Ubuntu

Download the `.deb` from [Releases](https://github.com/frankhildebrandt/JustPaper/releases) and install it:

```bash
sudo apt install ./JustPaper_*_amd64.deb
```

### Arch Linux

A source package lives in [`packaging/arch`](packaging/arch):

```bash
cd packaging/arch
makepkg -si
```

You can also run the **AppImage** from Releases.

### Windows

Download the installer (`*-setup.exe`) from [Releases](https://github.com/frankhildebrandt/JustPaper/releases). It is not signed for Windows, so Windows may warn you. It makes JustPaper the app for Markdown and Typst files and leaves all others alone.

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

JustPaper is **AGPLv3**. Bundled libraries are compatible (MIT, Apache-2.0, Unlicense, SIL OFL-1.1 for Courier Prime). See [LICENSE](LICENSE) and the [license of Courier Prime](licenses/CourierPrime.txt).

The rhyme lists build on [FrequencyWords](https://github.com/hermitdave/FrequencyWords) (CC BY-SA 4.0), the [CMU Pronouncing Dictionary](https://github.com/cmusphinx/cmudict) (BSD style), and [german-wordlist](https://github.com/enz/german-wordlist) (CC0), and are licensed under CC BY-SA 4.0. All sources and notices: [`src/rhymes/data/SOURCES.md`](src/rhymes/data/SOURCES.md).

The synonym lists build on [OpenThesaurus](https://www.openthesaurus.de/) (CC BY-SA 4.0), [Open English WordNet](https://github.com/globalwordnet/english-wordnet) (CC BY 4.0, with the WordNet license), and FrequencyWords, and are licensed under CC BY-SA 4.0. All sources and notices: [`src/synonyms/data/SOURCES.md`](src/synonyms/data/SOURCES.md).
