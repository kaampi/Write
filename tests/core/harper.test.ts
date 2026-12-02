import { afterAll, describe, expect, it } from "vitest";
import { LocalLinter } from "harper.js";
import { binaryInlined } from "harper.js/binaryInlined";
import { analyzeWithHarper } from "../../src/proofreading/harperAnalysis";

// Inlined binary is for Node tests only. The browser worker uses a separate asset.
const linter = new LocalLinter({ binary: binaryInlined });
afterAll(async () => { await linter.dispose(); });

describe("real Harper 3.2.0 WASM", () => {
  it("returns UTF-16 offsets and usable corrections after emoji", async () => {
    const text = "😀 This is an test.";
    const diagnostics = await analyzeWithHarper(linter, text);
    const article = diagnostics.find((d) => d.replacements.includes("a"));
    expect(article).toBeDefined();
    expect(article!.span).toEqual({ start: text.indexOf("an"), end: text.indexOf("an") + 2 });
    expect(text.slice(article!.span.start, article!.span.end)).toBe("an");
  }, 30_000);
  it("retains repeated occurrences and maps combining characters and paragraphs", async () => {
    const text = "😀 e\u0301. This is an test.\n\nThis is an test.";
    const diagnostics = await analyzeWithHarper(linter, text);
    const articles = diagnostics.filter((d) => d.replacements.includes("a") && text.slice(d.span.start, d.span.end) === "an");
    expect(articles).toHaveLength(2);
    expect(articles.map((d) => d.span.start)).toEqual([text.indexOf("an"), text.lastIndexOf("an")]);
  }, 30_000);
});
