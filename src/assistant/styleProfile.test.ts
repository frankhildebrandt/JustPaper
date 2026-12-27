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
