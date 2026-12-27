export const MAX_DOCUMENT_BYTES = 5_000_000;
export const MAX_DOCUMENT_MEGABYTES = MAX_DOCUMENT_BYTES / 1_000_000;

/**
 * Raised when a document exceeds `MAX_DOCUMENT_BYTES`.
 */
export class DocumentTooLargeError extends Error {}

/**
 * Raised when there is certainly no file at a path, unlike one that is there
 * but cannot be read.
 */
export class DocumentMissingError extends Error {}

const NOT_FOUND = /\(os error [23]\)$/;

/**
 * Returns whether the fs plugin failed to open a path because nothing is there:
 * code 2, or 3 on Windows when the folder is gone. Its `exists` cannot tell, as
 * it also answers false when the file must not be looked at.
 */
export function isNotFound(error: unknown): boolean {
  return NOT_FOUND.test(String(error));
}

const ALREADY_EXISTS = /\(os error (17|80|183)\)$/;

/**
 * Returns whether the fs plugin refused to create a file because the path is
 * taken: code 17, or 80 and 183 on Windows.
 */
export function isAlreadyExists(error: unknown): boolean {
  return ALREADY_EXISTS.test(String(error));
}
