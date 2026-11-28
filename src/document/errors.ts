export const MAX_DOCUMENT_BYTES = 5_000_000;
export const MAX_DOCUMENT_MEGABYTES = MAX_DOCUMENT_BYTES / 1_000_000;

/**
 * Raised when a document exceeds `MAX_DOCUMENT_BYTES`.
 */
export class DocumentTooLargeError extends Error {}
