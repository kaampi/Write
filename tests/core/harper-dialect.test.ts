import { afterAll, describe, expect, it } from "vitest";
import { LocalLinter } from "harper.js";
import { binaryInlined } from "harper.js/binaryInlined";
import { analyzeWithHarper, useHarperDialect } from "../../src/proofreading/harperAnalysis";
import { harperDialectFor, type HarperDialectName } from "../../src/proofreading/harperDialect";
import { englishManuscript } from "../../src/ui/harperPreference";

describe("harperDialectFor", () => {
  it("defaults to American for plain English and unspecific labels", () => {
    for (const language of ["", "English", "en", "en-US", "American English", "engelska", "English (US)"]) {
      expect(harperDialectFor(language)).toBe("American");
    }
  });

  it("recognizes British, Australian, Canadian and Indian, in words and in language codes", () => {
    expect(harperDialectFor("British English")).toBe("British");
    expect(harperDialectFor("en-GB")).toBe("British");
    expect(harperDialectFor("English (UK)")).toBe("British");
    expect(harperDialectFor("Australian English")).toBe("Australian");
    expect(harperDialectFor("en_AU")).toBe("Australian");
    expect(harperDialectFor("Canadian English")).toBe("Canadian");
    expect(harperDialectFor("en-CA")).toBe("Canadian");
    expect(harperDialectFor("Indian English")).toBe("Indian");
    expect(harperDialectFor("en-IN")).toBe("Indian");
  });

  it("maps varieties Harper has no dialect for onto British spelling", () => {
    for (const language of ["en-NZ", "en-IE", "en-ZA", "New Zealand English", "Irish English", "South African English"]) {
      expect(harperDialectFor(language)).toBe("British");
    }
  });
});

describe("englishManuscript", () => {
  it("accepts every variety Harper can check, and still rejects other languages", () => {
    for (const language of ["English", "en-GB", "British English", "Indian English", "English (AU)", "English (IN)", "Canadian English"]) {
      expect(englishManuscript(language)).toBe(true);
    }
    for (const language of ["Svenska", "Norsk", "sv-SE", "German"]) expect(englishManuscript(language)).toBe(false);
  });
});

const linter = new LocalLinter({ binary: binaryInlined });
afterAll(async () => { await linter.dispose(); });

/** Words flagged as mistakes under a dialect, with what Harper suggests instead. */
async function flaggedUnder(dialect: HarperDialectName, current: HarperDialectName, text: string) {
  const now = await useHarperDialect(linter, dialect, current);
  const found = await analyzeWithHarper(linter, text);
  return { now, flagged: found.map((d) => ({ word: text.slice(d.span.start, d.span.end), replacements: d.replacements })) };
}

describe("real Harper checks the chosen English", () => {
  const british = "The colour of the harbour made me organise my thoughts.";
  const american = "The color of the harbor made me organize my thoughts.";

  it("American flags British spellings but accepts American ones", async () => {
    const { now, flagged } = await flaggedUnder("American", "American", british);
    expect(now).toBe("American");
    expect(flagged.map((f) => f.word)).toEqual(expect.arrayContaining(["colour", "harbour"]));
    expect((await flaggedUnder("American", "American", american)).flagged).toEqual([]);
  }, 30_000);

  it("British accepts British spellings and flags American ones", async () => {
    const first = await flaggedUnder("British", "American", british);
    expect(first.now).toBe("British");
    expect(first.flagged).toEqual([]);
    const second = await flaggedUnder("British", "British", american);
    expect(second.flagged.map((f) => f.word)).toEqual(expect.arrayContaining(["color", "harbor"]));
  }, 30_000);

  it("changing dialect back and forth keeps working on the same linter", async () => {
    let current: HarperDialectName = "American";
    for (const dialect of ["Australian", "British", "Canadian", "American"] as const) {
      current = (await flaggedUnder(dialect, current, "A plain sentence.")).now;
      expect(current).toBe(dialect);
    }
    expect((await flaggedUnder("American", "American", british)).flagged.map((f) => f.word)).toContain("colour");
  }, 30_000);

  it("does not touch the linter when the dialect has not changed", async () => {
    const spy = { setDialect: async () => { throw new Error("should not be called"); } } as unknown as Parameters<typeof useHarperDialect>[0];
    await expect(useHarperDialect(spy, "British", "British")).resolves.toBe("British");
  });
});
