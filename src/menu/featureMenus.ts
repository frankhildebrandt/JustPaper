import { MARKDOWN_FEATURE_LABELS, MARKDOWN_SEPARATOR_BEFORE } from "../markdown/menu";
import type { SettingsBinding } from "../settings";
import { TYPST_FEATURE_LABELS, TYPST_SEPARATOR_BEFORE } from "../typst/menu";
import { separator, type MenuEntry, type SubmenuSpec } from "./spec";

type FeatureLabel<T extends string> = { id: T; text: string };

/**
 * Builds one toggle per feature with a separator before `separatorBefore`.
 */
function featureEntries<T extends string>(
  prefix: string,
  labels: readonly FeatureLabel<T>[],
  separatorBefore: T,
  enabled: Record<T, boolean>,
  toggle: (id: T) => void,
): MenuEntry[] {
  return labels.flatMap(({ id, text }): MenuEntry[] => [
    ...(id === separatorBefore ? [separator] : []),
    { kind: "check", id: `${prefix}-${id}`, text, checked: enabled[id], run: () => toggle(id) },
  ]);
}

/**
 * Describes the Markdown menu: graphic mode and per-feature toggles.
 * `refresh` re-syncs check marks after a toggle.
 */
export function markdownMenuSpec(settings: SettingsBinding, refresh: () => void): SubmenuSpec {
  const current = settings.get();
  return {
    text: "Markdown",
    entries: [
      {
        kind: "check",
        id: "markdown-graphic",
        text: "Grafisch",
        checked: current.markdownGraphic,
        run: () => {
          settings.setMarkdownGraphic(!settings.get().markdownGraphic);
          refresh();
        },
      },
      separator,
      ...featureEntries("markdown", MARKDOWN_FEATURE_LABELS, MARKDOWN_SEPARATOR_BEFORE, current.markdownFeatures, (id) => {
        settings.setMarkdownFeature(id, !settings.get().markdownFeatures[id]);
        refresh();
      }),
    ],
  };
}

/**
 * Describes the Typst menu of per-feature toggles.
 */
export function typstMenuSpec(settings: SettingsBinding, refresh: () => void): SubmenuSpec {
  return {
    text: "Typst",
    entries: featureEntries("typst", TYPST_FEATURE_LABELS, TYPST_SEPARATOR_BEFORE, settings.get().typstFeatures, (id) => {
      settings.setTypstFeature(id, !settings.get().typstFeatures[id]);
      refresh();
    }),
  };
}
