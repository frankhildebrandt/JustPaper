import { button, el } from "../dom";
import type { ActionField, ChoiceField, InfoField, SecretField, SelectField, SettingsField, ToggleField } from "./fields";

/**
 * Renders one settings row for `field`.
 */
export function renderField(field: SettingsField): HTMLElement {
  switch (field.kind) {
    case "choice":
      return renderChoice(field);
    case "select":
      return renderSelect(field);
    case "toggle":
      return renderToggle(field);
    case "info":
      return renderInfo(field);
    case "action":
      return renderAction(field);
    case "secret":
      return renderSecret(field);
  }
}

function labelBlock(label: string, hint?: string): HTMLElement {
  return el("span", { className: "settings-text" }, [
    el("span", { className: "settings-label", text: label }),
    ...(hint === undefined ? [] : [el("span", { className: "settings-hint", text: hint })]),
  ]);
}

/**
 * Renders a segmented radio group; swatch options become color dots.
 */
function renderChoice(field: ChoiceField): HTMLElement {
  const swatches = field.options.some((option) => option.swatch !== undefined);
  const options = field.options.map((option) => {
    const checked = option.value === field.current;
    const node = button(
      `${field.id}:${option.value}`,
      {
        className: swatches ? "settings-swatch" : "settings-segment",
        text: swatches ? "" : option.text,
        attrs: {
          role: "radio",
          "aria-checked": String(checked),
          ...(swatches ? { "aria-label": option.text, title: option.text } : {}),
        },
      },
      () => field.select(option.value),
    );
    if (option.swatch !== undefined) {
      node.style.setProperty("--swatch", option.swatch);
    }
    return node;
  });
  return el("div", { className: "settings-row" }, [
    labelBlock(field.label),
    el(
      "div",
      {
        className: swatches ? "settings-swatches" : "settings-segmented",
        attrs: { role: "radiogroup", "aria-label": field.label },
      },
      options,
    ),
  ]);
}

function renderSelect(field: SelectField): HTMLElement {
  const select = el(
    "select",
    { className: "settings-select", attrs: { "data-focus": field.id } },
    field.options.map(({ value, text }) => el("option", { text, attrs: { value } })),
  );
  select.value = field.current;
  select.addEventListener("change", () => field.select(select.value));
  return el("label", { className: "settings-row" }, [labelBlock(field.label, field.hint), select]);
}

/**
 * Renders a switch; the whole row is its label, so clicking anywhere toggles.
 */
function renderToggle(field: ToggleField): HTMLElement {
  const input = el("input", {
    className: "settings-switch",
    attrs: { type: "checkbox", role: "switch", "data-focus": field.id },
  });
  input.checked = field.checked;
  input.disabled = field.disabled === true;
  input.addEventListener("change", () => field.set(input.checked));
  const row = el("label", { className: "settings-row is-toggle" }, [labelBlock(field.label, field.hint), input]);
  row.classList.toggle("is-disabled", input.disabled);
  return row;
}

function renderInfo(field: InfoField): HTMLElement {
  return el("div", { className: "settings-row" }, [
    labelBlock(field.label, field.hint),
    ...(field.text === undefined ? [] : [el("span", { className: "settings-value", text: field.text })]),
  ]);
}

function renderAction(field: ActionField): HTMLElement {
  const action = button(field.id, { className: "settings-button", text: field.buttonText }, field.run);
  action.disabled = field.disabled === true;
  return el("div", { className: "settings-row", attrs: { "aria-live": "polite" } }, [
    labelBlock(field.label, field.hint),
    ...(field.other === undefined ? [action] : [besideOther(field.id, field.other, action)]),
  ]);
}

function besideOther(id: string, { buttonText, run }: NonNullable<ActionField["other"]>, action: HTMLElement): HTMLElement {
  return el("span", { className: "settings-buttons" }, [
    button(`${id}:other`, { className: "settings-button", text: buttonText }, run),
    action,
  ]);
}

/**
 * Renders a password input that submits on Enter or with its button.
 */
function renderSecret(field: SecretField): HTMLElement {
  const input = el("input", {
    className: "settings-secret",
    attrs: { type: "password", autocomplete: "off", "aria-label": field.label, "data-focus": field.id },
  });
  const form = el("form", { className: "settings-row" }, [
    labelBlock(field.label, field.hint),
    el("span", { className: "settings-secret-entry" }, [
      input,
      el("button", { className: "settings-button", text: field.buttonText, attrs: { type: "submit" } }),
    ]),
  ]);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = input.value.trim();
    if (value !== "") {
      field.submit(value);
    }
  });
  return form;
}
