import { Prec, type Extension } from "@codemirror/state";
import { EditorView, keymap, ViewPlugin } from "@codemirror/view";
import type { MenuPoint } from "../../menu/popUpMenu";
import type { SpellingIssue, SpellingPort } from "../../spelling/spellingPort";
import { posAtClick } from "../clickPosition";
import { correctionEntries } from "./correctionMenu";
import { innermostText } from "./innermostText";
import { SpellingMarks } from "./spellingMarks";

/**
 * Checks the text in the viewport with the system's checker, and more of it
 * while scrolling. Offers its corrections, by right click or with Alt-Enter for
 * the issue at the caret.
 * WebKit keeps checking what is typed, because its text replacement depends on
 * that; the class hides its marks (see writing.css). What the writer ignores
 * stays ignored until the window closes, also while the check is off.
 */
export function wholeTextSpelling(port: SpellingPort): Extension {
  const ignored = new Set<string>();
  const marks = ViewPlugin.define((view) => new SpellingMarks(view, port, ignored), {
    decorations: (plugin) => plugin.decorations,
  });

  const openMenu = async (
    view: EditorView,
    plugin: SpellingMarks,
    issue: SpellingIssue,
    at: MenuPoint,
  ): Promise<void> => {
    const { doc } = view.state;
    const entries = await correctionEntries(view, plugin, port, issue);
    if (plugin.isCurrent(doc)) {
      await port.showMenu(entries, at);
    }
  };

  const openMenuAtCaret = async (view: EditorView, plugin: SpellingMarks): Promise<void> => {
    const { doc, selection } = view.state;
    const { head } = selection.main;
    await plugin.finishWord();
    const issue = plugin.isCurrent(doc) ? plugin.issueAt(head) : undefined;
    const box = issue && view.coordsAtPos(issue.from);
    if (box) {
      await openMenu(view, plugin, issue, { x: box.left, y: box.bottom });
    }
  };

  return [
    marks,
    innermostText(),
    EditorView.contentAttributes.of({ class: "marks-own-spelling" }),
    EditorView.domEventHandlers({
      contextmenu: (event, view) => {
        const { clientX: x, clientY: y, target } = event;
        const pos = posAtClick(view, x, y);
        const onMark = target instanceof Element && target.closest(".spelling-mark") !== null;
        const plugin = view.plugin(marks);
        const issue = onMark && pos !== null ? plugin?.issueAt(pos) : undefined;
        if (!plugin || !issue) {
          return false;
        }
        void openMenu(view, plugin, issue, { x, y });
        return true;
      },
    }),
    Prec.high(
      keymap.of([
        {
          key: "Alt-Enter",
          run: (view) => {
            const plugin = view.plugin(marks);
            if (plugin) {
              void openMenuAtCaret(view, plugin);
            }
            return true;
          },
        },
      ]),
    ),
  ];
}
