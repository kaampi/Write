import { describe, expect, it } from "vitest";
import { isEnglishLanguage } from "@core/englishLanguage";
import { rareWordsSupported } from "@core/rareWords";

describe("rareWordsSupported", () => {
  it("applies to English and to an unspecified language, as before", () => {
    for (const language of ["", "   ", "English", "en", "en-GB", "British English", "English (US)"]) {
      expect(rareWordsSupported(language)).toBe(true);
    }
  });

  it("does not apply to a manuscript that names another language, so its words are not all flagged", () => {
    for (const language of ["Svenska", "Swedish", "sv-SE", "Norsk", "Deutsch", "Français"]) {
      expect(rareWordsSupported(language)).toBe(false);
    }
  });
});

describe("isEnglishLanguage", () => {
  it("is the same rule Harper uses to decide a manuscript is English", () => {
    expect(isEnglishLanguage("Canadian English")).toBe(true);
    expect(isEnglishLanguage("English (AU)")).toBe(true);
    expect(isEnglishLanguage("")).toBe(false);
    expect(isEnglishLanguage("Svenska")).toBe(false);
  });
});
