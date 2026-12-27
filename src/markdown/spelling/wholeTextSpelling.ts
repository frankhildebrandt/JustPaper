import { Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap, ViewPlugin } from "@codemirror/view";
import type { MenuPoint } from "../../menu/popUpMenu";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import { correctionEntries } from "./correctionMenu";
import { SpellingMarks } from "./spellingMarks";

/**
 * Checks the whole visible text with the system's checker and offers its
 * corrections, by right click or with Alt-Enter for the issue at the caret.
 * WebKit keeps checking what is typed, because its text replacement depends on
 * that; the class hides its marks (see writing.css).
 */
export function wholeTextSpelling(port: SpellingPort): Extension {
  const marks = ViewPlugin.define((view) => new SpellingMarks(view, port), {
    decorations: (plugin) => plugin.decorations,
  });

  const openMenu = async (view: EditorView, issue: SpellingIssue, at: MenuPoint): Promise<void> => {
    const plugin = view.plugin(marks);
    if (plugin) {
      await port.showMenu(await correctionEntries(view, plugin, port, issue), at);
    }
  };

  const openMenuAtCaret = async (view: EditorView): Promise<void> => {
    await view.plugin(marks)?.finishWord();
    const issue = view.plugin(marks)?.issueAt(view.state.selection.main.head);
    const box = issue && view.coordsAtPos(issue.from);
    if (box) {
      await openMenu(view, issue, { x: box.left, y: box.bottom });
    }
  };

  return [
    marks,
    EditorView.contentAttributes.of({ class: "marks-own-spelling" }),
    EditorView.domEventHandlers({
      contextmenu: (event, view) => {
        const { clientX: x, clientY: y, target } = event;
        const pos = view.posAtCoords({ x, y });
        const onMark = target instanceof Element && target.closest(".spelling-mark") !== null;
        const issue = onMark && pos !== null ? view.plugin(marks)?.issueAt(pos) : undefined;
        if (!issue) {
          return false;
        }
        void openMenu(view, issue, { x, y });
        return true;
      },
    }),
    Prec.high(
      keymap.of([
        {
          key: "Alt-Enter",
          run: (view) => {
            void openMenuAtCaret(view);
            return true;
          },
        },
      ]),
    ),
  ];
}
