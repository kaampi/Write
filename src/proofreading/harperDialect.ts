/**
 * Which English Harper checks a manuscript against. Harper itself defaults to
 * American English, so without this a British manuscript gets "colour" and
 * "organise" flagged as mistakes. Pure and free of `harper.js`, so the editor
 * can use it without loading the WASM engine.
 */
export type HarperDialectName = "American" | "British" | "Australian" | "Canadian" | "Indian";

/**
 * Picks the dialect from the manuscript's language field (free text: "English",
 * "British English", "en-GB", "English (UK)" …). Anything that does not name a
 * specific variant — including plain "English" and "en-US" — is American, which
 * is Harper's own default. New Zealand, Irish and South African English follow
 * British spelling, and Harper has no dialect of their own, so they map to
 * British.
 */
export function harperDialectFor(language: string): HarperDialectName {
  const value = language.trim().toLowerCase();
  if (/\baustralian\b|^en[-_]au\b|\(au\)/.test(value)) return "Australian";
  if (/\bcanadian\b|^en[-_]ca\b|\(ca\)/.test(value)) return "Canadian";
  if (/\bindian\b|^en[-_]in\b|\(in\)/.test(value)) return "Indian";
  if (/\bbritish\b|\buk\b|^en[-_](gb|uk|ie|nz|za)\b|\((gb|uk|ie|nz|za)\)|\b(new zealand|irish|south african)\b/.test(value)) return "British";
  return "American";
}
