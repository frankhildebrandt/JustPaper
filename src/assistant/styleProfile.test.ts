import { expect, it } from "vitest";
import { withDecisions } from "./styleProfile";

const decision = (suggestion: string, accepted = true) => ({ accepted, passage: "Zeile eins\n  Zeile zwei", suggestion });

it("adds decisions as readable lines under one heading", () => {
  const once = withDecisions("# Mein Stil\n\nKurze Sätze.\n", [decision("Neu")]);
  const twice = withDecisions(once, [decision("Anders", false)]);
  expect(twice).toBe(
    [
      "# Mein Stil",
      "",
      "Kurze Sätze.",
      "",
      "## Entscheidungen",
      "",
      "- Übernommen: „Zeile eins / Zeile zwei“ → „Neu“",
      "- Abgelehnt: „Zeile eins / Zeile zwei“ → „Anders“",
      "",
    ].join("\n"),
  );
});

it("quotes only the last words in front of a continuation", () => {
  const passage = `Anfang. ${"Viele Worte. ".repeat(30)}Und dann\n`;
  const profile = withDecisions("", [{ accepted: true, passage, suggestion: "\n\nging er.", continues: true }]);
  expect(profile).toMatch(/^- Übernommen: „… (?:Viele |Worte\. )+Und dann“ weiter mit „ging er\.“$/m);
  expect(profile.length).toBeLessThan(250);
});

it("forgets the oldest decisions first and keeps what the writer added", () => {
  let profile = "# Mein Stil\n";
  for (let index = 0; index < 32; index += 1) {
    profile = withDecisions(profile, [decision(`Nr. ${index};`)]);
    if (index === 5) profile += "- Nie „spannend“ schreiben.\n";
  }
  expect(profile.match(/Übernommen/g)).toHaveLength(30);
  expect(profile).not.toContain("Nr. 1;");
  expect(profile).toContain("Nr. 2;");
  expect(profile).toContain("- Nie „spannend“ schreiben.");
});

it("finds its section in a file with Windows line endings and keeps them", () => {
  const profile = "# Mein Stil\r\n\r\n## Entscheidungen\r\n\r\n- Übernommen: „a“ → „b“\r\n";
  expect(withDecisions(profile, [decision("Neu")])).toBe(
    `${profile}- Übernommen: „Zeile eins / Zeile zwei“ → „Neu“\r\n`,
  );
});

it("counts and adds only in its own section", () => {
  const own = "- Abgelehnt: Floskeln.\n".repeat(30);
  const rules = `# Mein Stil\n\n${own}\n## Entscheidungen\n\n- Übernommen: „a“ → „b“\n`;
  const after = `\n## Vermeiden\n\n${own}`;
  expect(withDecisions(rules + after, [decision("Neu")])).toBe(
    `${rules}- Übernommen: „Zeile eins / Zeile zwei“ → „Neu“\n${after}`,
  );
});

it("keeps the indentation of what the writer put first in the section", () => {
  const profile = "# Mein Stil\n\n## Entscheidungen\n\n    Refrain\n      eingerückt\n";
  expect(withDecisions(profile, [decision("Neu")])).toBe(`${profile}- Übernommen: „Zeile eins / Zeile zwei“ → „Neu“\n`);
});

it("cuts a long quote without halving an emoji", () => {
  const passage = `a${"😀".repeat(100)}`;
  const profile = withDecisions("", [
    { accepted: true, passage, suggestion: passage },
    { accepted: true, passage: `${passage}b`, suggestion: "Neu", continues: true },
  ]);
  expect(profile).toContain(`→ „a${"😀".repeat(79)} …“`);
  expect(profile).toContain(`„… ${"😀".repeat(79)}b“ weiter mit`);
});
