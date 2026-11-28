import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type AppSettings, type SettingsBinding } from "../settings";
import type { ChoiceField, SettingsField, ToggleField } from "./fields";
import { appearanceSection, editorSection, markdownSection, typstSection } from "./sections";

function fakeSettings(log: string[], overrides: Partial<AppSettings> = {}): SettingsBinding {
  const current = { ...DEFAULT_SETTINGS, ...overrides };
  const record = (name: string) => (...args: unknown[]) => void log.push(`${name} ${args.join(" ")}`);
  return {
    get: () => current,
    setFontSize: record("font"),
    setHighlightColor: record("color"),
    setAppearance: record("appearance"),
    setViewMode: record("view"),
    setParserMode: record("parser"),
    setHighlightMode: record("highlight"),
    setMarkdownFeature: record("markdown"),
    setMarkdownGraphic: record("graphic"),
    setTypstFeature: record("typst"),
    setAutoCheckUpdates: record("auto-check"),
    setAutoInstallUpdates: record("auto-install"),
    onChange: () => () => undefined,
  };
}

function allFields(groups: { fields: SettingsField[] }[]): SettingsField[] {
  return groups.flatMap((group) => group.fields);
}

describe("appearanceSection", () => {
  it("marks the current choices and routes picks through the settings", () => {
    const log: string[] = [];
    const section = appearanceSection(fakeSettings(log, { appearance: "dark" }));
    const appearance = allFields(section.groups).find((f) => f.id === "appearance") as ChoiceField;
    expect(appearance.current).toBe("dark");
    appearance.select("light");
    expect(log).toEqual(["appearance light"]);
  });

  it("shows accent colors as swatches", () => {
    const section = appearanceSection(fakeSettings([]));
    const accent = allFields(section.groups).find((f) => f.id === "accent") as ChoiceField;
    expect(accent.options[0]).toEqual({ value: "blue", text: "Blau", swatch: "var(--accent-blue)" });
  });

  it("ignores values that are not one of the choices", () => {
    const log: string[] = [];
    const section = appearanceSection(fakeSettings(log));
    const fontSize = allFields(section.groups).find((f) => f.id === "font-size") as ChoiceField;
    fontSize.select("huge");
    expect(log).toEqual([]);
  });
});

describe("editorSection", () => {
  it("lists view, parser, and highlight modes", () => {
    const ids = allFields(editorSection(fakeSettings([])).groups).map((f) => f.id);
    expect(ids).toEqual(["view-mode", "parser-mode", "highlight-mode"]);
  });
});

describe("markdownSection", () => {
  it("splits features where the menu draws its separator", () => {
    const section = markdownSection(fakeSettings([]));
    expect(section.groups.map((group) => group.title)).toEqual([undefined, "Auszeichnung", "Blöcke & Medien"]);
    expect(section.groups[2]?.fields[0]?.id).toBe("markdown-table");
  });

  it("toggles one feature at a time", () => {
    const log: string[] = [];
    const section = markdownSection(fakeSettings(log));
    const table = allFields(section.groups).find((f) => f.id === "markdown-table") as ToggleField;
    table.set(false);
    expect(log).toEqual(["markdown table false"]);
  });
});

describe("typstSection", () => {
  it("covers every typst feature", () => {
    const section = typstSection(fakeSettings([]));
    const fields = allFields(section.groups);
    expect(fields.every((f) => f.kind === "toggle")).toBe(true);
    expect(fields.map((f) => f.id)).toContain("typst-math");
  });
});
