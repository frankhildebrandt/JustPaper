export function withoutUnwanted<T extends { text: string; isSimilar?: boolean }>(terms: readonly T[], language: "de" | "en"): T[];
export function isCoarse(text: string, language: "de" | "en"): boolean;
