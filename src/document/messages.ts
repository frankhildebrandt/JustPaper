import { MAX_DOCUMENT_MEGABYTES } from "./errors";

const quoted = (name: string): string => `„${name}“`;

/**
 * German UI wording of the document layer, kept in one place.
 */
export const messages = {
  cannotSave: (name: string) => `${quoted(name)} konnte nicht gespeichert werden.`,
  unreadable: (name: string) =>
    `${quoted(name)} kann nicht gelesen werden und wurde deshalb nicht überschrieben. Der Text im Editor ist nicht gespeichert. „Speichern unter …“ ist weiter möglich.`,
  cannotOpen: (name: string) => `${quoted(name)} konnte nicht geöffnet werden.`,
  tooLarge: (name: string) =>
    `${quoted(name)} ist größer als ${MAX_DOCUMENT_MEGABYTES} MB.`,
  alreadyExists: (name: string) => `${quoted(name)} existiert bereits.`,
  cannotRename: (name: string) => `${quoted(name)} konnte nicht umbenannt werden.`,
  cannotCreate: (name: string) => `${quoted(name)} konnte nicht angelegt werden.`,
  revealedInstead: (name: string) =>
    `${quoted(name)} wird aus Sicherheitsgründen nicht direkt geöffnet, sondern im Dateimanager gezeigt.`,
  watchUnavailable: (name: string) =>
    `Änderungen von außen an ${quoted(name)} werden nicht erkannt.`,
  outsideProject: "Die gewählte Datei liegt außerhalb des Projekts.",
  wikiOutsideProject: "Der Wiki-Link zeigt aus dem Projekt heraus.",
  includeOutsideProject: "Das Include zeigt aus dem Projekt heraus.",
  projectUnreadable: "Das Projekt konnte nicht gelesen werden.",
  askSaveChanges: "Sollen die Änderungen gespeichert werden?",
  askSaveMissing: (name: string) =>
    `${quoted(name)} ist nicht mehr auffindbar. Der Text ist nur noch in JustPaper.`,
  askReload: (name: string) =>
    `${quoted(name)} wurde außerhalb von JustPaper geändert. Neu laden und die eigenen Änderungen verwerfen?`,
  buttons: {
    save: "Speichern",
    saveAs: "Speichern unter …",
    discard: "Nicht speichern",
    cancel: "Abbrechen",
    reload: "Neu laden",
    keep: "Meine Version behalten",
  },
} as const;
