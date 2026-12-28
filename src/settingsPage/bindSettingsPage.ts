import type { SettingsSection } from "./fields";
import { renderSettings } from "./renderSettings";

type SettingsPageOptions = {
  sections: () => SettingsSection[];
  /** Made inert while the page is open, so focus and clicks stay on the page. */
  background: readonly HTMLElement[];
  /** Runs whenever the user gets to see the section with `sectionId`. */
  onShow: (sectionId: string) => void;
  onClose: () => void;
};

export type SettingsPage = {
  /** Opens the page, at the section with `sectionId` if one is given. */
  open: (sectionId?: string) => void;
  close: () => void;
  isOpen: () => boolean;
  /** Whether the user sees the section with `sectionId`. */
  shows: (sectionId: string) => boolean;
  /** Redraws the open page, or only does so while the section with `sectionId` is shown. */
  refresh: (sectionId?: string) => void;
};

/**
 * Shows the settings as a modal overlay inside the window. Escape closes it;
 * the last visited section is kept for the next opening. Opening focuses the
 * dialog itself, so Tab starts at the sidebar without a stray focus ring.
 */
export function bindSettingsPage(root: HTMLElement, options: SettingsPageOptions): SettingsPage {
  let activeId = "";
  let isOpen = false;

  const render = (): void => {
    renderSettings(root, options.sections(), { activeId, navigate, close });
  };

  const navigate = (sectionId: string): void => {
    activeId = sectionId;
    render();
    options.onShow(activeId);
  };

  const onKeyDown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  const setBackgroundInert = (inert: boolean): void => {
    for (const element of options.background) {
      element.inert = inert;
    }
  };

  function close(): void {
    if (!isOpen) {
      return;
    }
    isOpen = false;
    root.hidden = true;
    root.replaceChildren();
    setBackgroundInert(false);
    window.removeEventListener("keydown", onKeyDown, true);
    options.onClose();
  }

  return {
    open: (sectionId) => {
      if (sectionId !== undefined) {
        activeId = sectionId;
      }
      if (isOpen) {
        navigate(activeId);
        return;
      }
      isOpen = true;
      root.hidden = false;
      setBackgroundInert(true);
      window.addEventListener("keydown", onKeyDown, true);
      navigate(activeId);
      root.focus();
    },
    close,
    isOpen: () => isOpen,
    shows: (sectionId) => isOpen && sectionId === activeId,
    refresh: (sectionId = activeId) => {
      if (isOpen && sectionId === activeId) {
        render();
      }
    },
  };
}
