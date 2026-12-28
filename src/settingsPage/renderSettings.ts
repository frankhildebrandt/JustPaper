import { button, el } from "../dom";
import type { SettingsGroup, SettingsSection } from "./fields";
import { renderField } from "./renderFields";

type SettingsView = {
  activeId: string;
  navigate: (sectionId: string) => void;
  close: () => void;
};

const TITLE_ID = "settings-title";

/**
 * Replaces the content of `root` with the sidebar and the active section.
 * Focus, scroll position, and a half-typed secret survive the re-render, so
 * the page can redraw on every settings or updater change.
 */
export function renderSettings(
  root: HTMLElement,
  sections: readonly SettingsSection[],
  view: SettingsView,
): void {
  const focusKey = (document.activeElement as HTMLElement | null)?.dataset.focus;
  const typed = secretsIn(root).map(({ value }) => value);
  const scrollTop = root.querySelector(".settings-content")?.scrollTop ?? 0;
  const active = sections.find((section) => section.id === view.activeId) ?? sections[0];
  if (active === undefined) {
    return;
  }

  const content = el("section", { className: "settings-content", attrs: { "aria-labelledby": TITLE_ID } }, [
    el("header", { className: "settings-header" }, [
      el("h2", { className: "settings-title", text: active.title, attrs: { id: TITLE_ID } }),
      button("close", { className: "settings-close", attrs: { "aria-label": "Schließen" } }, view.close),
    ]),
    ...active.groups.map(renderGroup),
  ]);
  root.replaceChildren(
    el("div", { className: "settings-panel" }, [renderNav(sections, active.id, view.navigate), content]),
  );
  content.scrollTop = root.dataset.section === active.id ? scrollTop : 0;
  root.dataset.section = active.id;
  secretsIn(root).forEach((input, index) => (input.value = typed[index] ?? ""));
  restoreFocus(root, focusKey);
}

function secretsIn(root: HTMLElement): HTMLInputElement[] {
  return [...root.querySelectorAll<HTMLInputElement>(".settings-secret")];
}

function renderNav(
  sections: readonly SettingsSection[],
  activeId: string,
  navigate: (sectionId: string) => void,
): HTMLElement {
  return el("nav", { className: "settings-nav", attrs: { "aria-label": "Einstellungen" } }, [
    el("div", { className: "settings-nav-title", text: "Einstellungen" }),
    ...sections.map((section) =>
      button(
        `nav:${section.id}`,
        {
          className: "settings-nav-item",
          text: section.title,
          attrs: section.id === activeId ? { "aria-current": "page" } : {},
        },
        () => navigate(section.id),
      ),
    ),
  ]);
}

function renderGroup(group: SettingsGroup): HTMLElement {
  return el("div", { className: "settings-group" }, [
    ...(group.title === undefined ? [] : [el("h3", { className: "settings-group-title", text: group.title })]),
    el("div", { className: "settings-card" }, group.fields.map(renderField)),
  ]);
}

function restoreFocus(root: HTMLElement, focusKey: string | undefined): void {
  if (focusKey === undefined) {
    return;
  }
  const target = [...root.querySelectorAll<HTMLElement>("[data-focus]")].find(
    (node) => node.dataset.focus === focusKey,
  );
  target?.focus();
}
