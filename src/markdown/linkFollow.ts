import type { Extension } from "@codemirror/state";
import { EditorView, type KeyBinding } from "@codemirror/view";
import { backendFor } from "./backendFor";
import { posAtClick } from "./clickPosition";
import { openExternalUrl } from "./openExternalUrl";

/** App callbacks for links the editor cannot open itself. */
export type LinkFollowHandlers = {
  wiki?: (target: string) => void;
  include?: (path: string) => void;
};

/**
 * Follows the link at `offset`: http(s) links open externally, wiki links
 * and Typst includes go to the app. Returns whether a link was followed.
 */
function followLinkAt(
  view: EditorView,
  offset: number,
  handlers: LinkFollowHandlers,
): boolean {
  const target = backendFor(view.state).linkAt(view.state, offset);
  if (!target) {
    return false;
  }
  if (target.kind === "external") {
    void openExternalUrl(target.href);
    return true;
  }
  if (target.kind === "wiki" && handlers.wiki) {
    handlers.wiki(target.target);
    return true;
  }
  if (target.kind === "include" && handlers.include) {
    handlers.include(target.path);
    return true;
  }
  return false;
}

/**
 * Mod-Enter follows the link under the caret.
 */
export function linkFollowKey(handlers: LinkFollowHandlers): KeyBinding {
  return {
    key: "Mod-Enter",
    run: (view) => followLinkAt(view, view.state.selection.main.head, handlers),
  };
}

/**
 * Cmd/Ctrl-click follows the link under the pointer.
 */
export function linkFollowClick(handlers: LinkFollowHandlers): Extension {
  return EditorView.domEventHandlers({
    click: (event, view) => {
      if (!event.metaKey && !event.ctrlKey) {
        return false;
      }
      const pos = posAtClick(view, event.clientX, event.clientY);
      return pos !== null && followLinkAt(view, pos, handlers);
    },
  });
}
