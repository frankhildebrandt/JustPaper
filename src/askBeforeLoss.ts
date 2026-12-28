import { message } from "@tauri-apps/plugin-dialog";

export const DIALOG_TITLE = "JustPaper";

type Answer<T> = { label: string; value: T };

/**
 * Asks before text may get lost. Return presses the first button, so that one
 * is the `safe` answer. Escape counts as the last one on Windows and Linux, so
 * that one only cancels, as does everything that is no answer.
 */
export async function askBeforeLoss<T>(
  text: string,
  safe: Answer<T>,
  risky: Answer<T>,
): Promise<T | "cancel"> {
  const choice: string = await message(text, {
    title: DIALOG_TITLE,
    kind: "warning",
    buttons: { yes: safe.label, no: risky.label, cancel: "Abbrechen" },
  });
  return [safe, risky].find(({ label }) => label === choice)?.value ?? "cancel";
}
