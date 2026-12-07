/**
 * Whether a manuscript's free-text "Prose language" names English (or one of its
 * regional varieties): "English", "en", "en-GB", "British English",
 * "English (UK)", "engelska" … Used to decide where English-only aids apply —
 * Harper proofreading, and the word list behind "uncommon words". An empty
 * language is not English here; callers decide what an unspecified language means.
 */
export function isEnglishLanguage(language: string): boolean {
  return /^(?:en(?:[-_][a-z0-9]+)*|english|engelska?|(?:american|british|australian|canadian|indian) english|english \((?:us|uk|au|ca|in|american|british|australian|canadian|indian)\))$/i.test(
    language.trim()
  );
}
