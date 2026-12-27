import { expect, it } from "vitest";
import { isNotFound } from "./errors";

const failure = (path: string, reason: string): string =>
  `failed to open file at path: ${path} with error: ${reason}`;

it.each([
  [failure("/p/a.md", "No such file or directory (os error 2)"), true],
  [failure("C:\\p\\a.md", "Das System kann den angegebenen Pfad nicht finden. (os error 3)"), true],
  [failure("/p/a.md", "Permission denied (os error 13)"), false],
  [failure("/p/(os error 2)", "Permission denied (os error 13)"), false],
  [failure("/p/a.md", "Host is down (os error 64)"), false],
  ["forbidden path: /p/a.md", false],
  [new TypeError("The encoded data was not valid."), false],
])("takes only a file that is certainly missing for missing: %s", (error, expected) => {
  expect(isNotFound(error)).toBe(expected);
});
