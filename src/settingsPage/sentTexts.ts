import { INSTRUCTIONS } from "../assistant/instructions";
import type { SettingsGroup } from "./fields";

const { improve, continue: goOn, rhyme, check, sources, learn } = INSTRUCTIONS;

const SENT: readonly { id: string; label: string; hint: string }[] = [
  {
    id: "sent-always",
    label: "Nur auf deine Anfrage",
    hint: "JustPaper sendet Text erst an OpenAI, wenn du es mit einem dieser Befehle willst. Die Anweisung zum Befehl geht immer mit.",
  },
  {
    id: "sent-improve",
    label: improve.title,
    hint: "Auswahl oder aktueller Absatz, höchstens 6.000 Zeichen. Dazu dein Stilprofil.",
  },
  {
    id: "sent-continue",
    label: goOn.title,
    hint: "Höchstens 6.000 Zeichen vor und 1.000 hinter dem Cursor oder dem Ende der Auswahl. Dazu dein Stilprofil.",
  },
  {
    id: "sent-rhyme",
    label: rhyme.title,
    hint: "Auswahl oder aktueller Absatz, auf einer leeren Zeile der Absatz davor, höchstens 6.000 Zeichen. Dazu Thema, Vorgaben und dein Stilprofil.",
  },
  {
    id: "sent-research",
    label: `${check.title}, ${sources.title}`,
    hint: "Auswahl oder aktueller Absatz, höchstens 6.000 Zeichen. Ohne Stilprofil.",
  },
  {
    id: "sent-learn",
    label: learn.title,
    hint: "Auswahl oder der ganze Text, höchstens 60.000 Zeichen. Dazu dein bisheriges Stilprofil.",
  },
];

/** Tells for each command what goes to OpenAI. */
export function sentTexts(): SettingsGroup {
  return { title: "Was gesendet wird", fields: SENT.map((row) => ({ kind: "info", ...row })) };
}
