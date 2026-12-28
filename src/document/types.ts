export type SearchHit = {
  path: string;
  line: number;
  text: string;
};

export type ProjectNote = {
  path: string;
  content: string;
};

export type DocumentContent = {
  getText: () => string;
  setText: (text: string, caretLine?: number, resetUndo?: boolean) => void;
  getCaretOffset: () => number;
  setCaretOffset: (offset: number) => void;
  revealCaret: () => void;
  focus: () => void;
  onChange: (listener: () => void) => () => void;
  onCaretOrDoc: (listener: () => void) => () => void;
};

export type DocumentBinding = {
  newDocument: () => Promise<void>;
  open: () => Promise<void>;
  openFolder: () => Promise<void>;
  openTypstDocument: () => Promise<void>;
  save: () => Promise<boolean>;
  saveAs: () => Promise<boolean>;
  rename: (nextDisplayName: string) => Promise<boolean>;
  openRecent: (path: string) => Promise<void>;
  /** Opens a file by absolute path, e.g. from the Finder or the terminal. */
  openFile: (path: string, caretLine?: number) => Promise<void>;
  /** Makes `root` the project folder without asking for it. */
  openRoot: (root: string) => Promise<void>;
  openProjectFile: (relativePath: string, caretLine?: number) => Promise<void>;
  followWiki: (target: string) => Promise<void>;
  followTypstInclude: (includePath: string) => Promise<void>;
  listFiles: () => Promise<string[]>;
  listAssets: () => Promise<string[]>;
  readNotes: () => Promise<ProjectNote[]>;
  search: (query: string) => Promise<SearchHit[]>;
  tagsFor: (relativePath: string) => string[];
  path: () => string | null;
  projectRoot: () => string | null;
  typstMain: () => string | null;
  recents: () => string[];
  /** Adopts recent files that another window opened. */
  reloadRecents: () => void;
  isDirty: () => boolean;
  /** Whether the file of the open text was deleted or moved outside the app. */
  isFileMissing: () => boolean;
  /** Whether unsaved text gets to disk on its own; not after a failure or without a file. */
  savesItself: () => boolean;
  prepareToQuit: () => Promise<boolean>;
  /** Registers work that runs after the user agreed to quit, right before the window closes. */
  addQuitTask: (task: () => Promise<void>) => () => void;
  goBack: () => Promise<void>;
  goForward: () => Promise<void>;
  onRecentsChange: (listener: () => void) => () => void;
  onSessionChange: (listener: () => void) => () => void;
  /** Reports that another text took the place of the open one, unlike a new name for it. */
  onDocumentSwitch: (listener: () => void) => () => void;
  /** Reports every session update, including a save of the same file. */
  onStateChange: (listener: () => void) => () => void;
  disconnect: () => void;
};
