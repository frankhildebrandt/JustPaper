import { el } from "../dom";
import type { Choice } from "../menu/spec";
import { INNER_RHYME_CHOICES, RHYME_PURITY_CHOICES, RHYME_SCHEME_CHOICES, RHYME_SYLLABLE_CHOICES } from "../settingsChoices";
import { parseScheme, type RhymeOptions } from "./rhymeOrder";
import { quoted } from "./styleProfile";

/** What the writer asks for: the options, and what the passage is about. */
export type RhymeWish = RhymeOptions & { topic: string };

/** Stands for the writer's own letters; no scheme is written in small ones. */
const OWN_SCHEME = "own";
const SCHEME_HINT_ID = "rhyme-scheme-hint";
const SCHEME_HINT = "Nur Buchstaben von A bis Z, höchstens 16.";

/** Asks how `passage` should rhyme. Nothing happens before the writer submits a valid form. */
export function rhymeForm(passage: string, wish: RhymeWish, onSubmit: (wish: RhymeWish) => void): HTMLFormElement {
  const isPreset = RHYME_SCHEME_CHOICES.some(({ value }) => value === wish.rhymeScheme);
  const topic = textField("Thema", wish.topic, { placeholder: "Worum es geht, wenn du es sagen magst", maxlength: "500" });
  const scheme = choiceField(
    "Reimschema",
    [...RHYME_SCHEME_CHOICES, { value: OWN_SCHEME, id: "scheme-own", text: "Eigenes" }],
    isPreset ? wish.rhymeScheme : OWN_SCHEME,
  );
  const ownScheme = ownSchemeField(isPreset ? "" : wish.rhymeScheme);
  const inner = choiceField("Binnenreime", INNER_RHYME_CHOICES, wish.innerRhymes);
  const syllables = choiceField("Reimsilben", RHYME_SYLLABLE_CHOICES, wish.rhymeSyllables);
  const purity = choiceField("Reinheit", RHYME_PURITY_CHOICES, wish.rhymePurity);

  const form = el("form", { className: "rhyme-form" }, [
    el("p", { className: "assistant-detail rhyme-passage", text: `Ersetzt ${quoted(passage)}` }),
    ...[topic, scheme, inner, syllables, purity].map(({ row }) => row),
    el("div", { className: "assistant-actions" }, [
      el("button", { className: "assistant-button", text: "Reime vorschlagen", attrs: { type: "submit" } }),
    ]),
  ]);
  const showOwnScheme = (): void => {
    if (scheme.value() === OWN_SCHEME) {
      scheme.row.after(ownScheme.row);
    } else {
      ownScheme.row.remove();
    }
  };
  showOwnScheme();
  scheme.row.addEventListener("change", showOwnScheme);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const rhymeScheme = scheme.value() === OWN_SCHEME ? ownScheme.read() : scheme.value();
    if (rhymeScheme !== undefined) {
      onSubmit({
        topic: topic.input.value.trim(),
        rhymeScheme,
        innerRhymes: inner.value(),
        rhymeSyllables: syllables.value(),
        rhymePurity: purity.value(),
      });
    }
  });
  return form;
}

/** A text field for the writer's own letters. `read` refuses anything else with a hint beside it. */
function ownSchemeField(current: string): { row: HTMLElement; read: () => string | undefined } {
  const { row, input } = textField("Eigenes Schema", current, { placeholder: "AABBA", "aria-describedby": SCHEME_HINT_ID });
  const hint = el("span", { className: "assistant-detail rhyme-hint", attrs: { id: SCHEME_HINT_ID, role: "alert" } });
  const setRefused = (isRefused: boolean): void => {
    input.setAttribute("aria-invalid", String(isRefused));
    hint.textContent = isRefused ? SCHEME_HINT : "";
  };
  row.append(hint);
  input.classList.add("is-short");
  input.addEventListener("input", () => setRefused(false));
  return {
    row,
    read: () => {
      const scheme = parseScheme(input.value);
      if (scheme === undefined) {
        setRefused(true);
        input.focus();
      }
      return scheme;
    },
  };
}

function textField(label: string, current: string, attrs: Record<string, string>): { row: HTMLElement; input: HTMLInputElement } {
  const input = el("input", { className: "rhyme-input", attrs: { type: "text", autocomplete: "off", ...attrs } });
  input.value = current;
  return { row: el("label", { className: "rhyme-field" }, [labelOf(label), input]), input };
}

/** A row of options, of which exactly one is chosen. */
function choiceField<T>(label: string, choices: readonly Choice<T>[], current: T): { row: HTMLElement; value: () => T } {
  const options = choices.map(({ value, id, text }) => {
    const input = el("input", { attrs: { type: "radio", name: label, value: id } });
    input.checked = value === current;
    return { value, input, node: el("label", { className: "settings-segment rhyme-choice" }, [input, document.createTextNode(text)]) };
  });
  const row = el("div", { className: "rhyme-field", attrs: { role: "radiogroup", "aria-label": label } }, [
    labelOf(label),
    el("div", { className: "settings-segmented" }, options.map(({ node }) => node)),
  ]);
  return { row, value: () => options.find(({ input }) => input.checked)?.value ?? current };
}

function labelOf(text: string): HTMLElement {
  return el("span", { className: "rhyme-label", text });
}
