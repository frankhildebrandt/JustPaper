import type { Extension } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import { AnswerCache } from "../answerCache";
import type { RhymeMark } from "../rhymes/stanzaRhymes";
import { kindField } from "./editorFields";
import { stanzasAround } from "./stanzas";

const TYPING_PAUSE_MS = 400;

/** How many colors rhymeColors.css has; a long stanza starts over with the first. */
const COLORS = 8;

/** Finds the rhymes in each of the given stanzas. */
export type RhymeFinder = (stanzas: readonly string[]) => Promise<RhymeMark[][]>;

/** Gives the words of a visible stanza that rhyme one color. */
export function rhymeColors(find: RhymeFinder): Extension {
  return ViewPlugin.define((view) => new RhymeColors(view, find), {
    decorations: (plugin) => plugin.decorations,
  });
}

/**
 * Asks for the rhymes once the writer pauses. Until the answer is there, the
 * colors move along with the text; an answer for an earlier text or place is
 * dropped.
 */
class RhymeColors {
  decorations: DecorationSet = Decoration.none;
  private readonly cache: AnswerCache<RhymeMark[]>;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Counts what made earlier answers void. */
  private version = 0;

  constructor(
    private readonly view: EditorView,
    find: RhymeFinder,
  ) {
    this.cache = new AnswerCache(find);
    this.schedule(0);
  }

  update({ docChanged, changes, viewportChanged, state, startState }: ViewUpdate): void {
    if (docChanged) {
      this.decorations = this.decorations.map(changes);
      this.schedule(TYPING_PAUSE_MS);
    } else if (viewportChanged || state.field(kindField) !== startState.field(kindField)) {
      this.schedule(this.timer === undefined ? 0 : TYPING_PAUSE_MS);
    }
  }

  destroy(): void {
    this.version++;
    clearTimeout(this.timer);
  }

  private schedule(delay: number): void {
    this.version++;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      void this.color();
    }, delay);
  }

  private async color(): Promise<void> {
    const { version, view } = this;
    const { state, viewport } = view;
    const stanzas = state.field(kindField) === "code" ? [] : stanzasAround(state, viewport);
    await this.cache.request(stanzas.map(({ text }) => text));
    if (version === this.version) {
      const marks = stanzas.flatMap(({ from, text }) =>
        (this.cache.get(text) ?? []).map((mark) => colorOf(mark).range(from + mark.from, from + mark.to)),
      );
      this.decorations = Decoration.set(marks, true);
      view.dispatch({});
    }
  }
}

function colorOf(mark: RhymeMark): Decoration {
  return Decoration.mark({ class: rhymeClass(mark) });
}

/** The class that gives a rhyming word the color of its group. */
export function rhymeClass({ group, isRough }: RhymeMark): string {
  return `rhyme rhyme-${group % COLORS}${isRough ? " is-rough" : ""}`;
}
