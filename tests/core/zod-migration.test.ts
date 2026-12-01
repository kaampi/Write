import { describe, expect, it } from "vitest";
import { ProofreadJobSchema } from "../../src/core/proofreadSchema";

const legacyJob = { id: "job-1", started_at: "2026-01-01", updated_at: "2026-01-01", status: "paused", stage: "grammar" };

describe("Zod 4 proofread compatibility", () => {
  it("restores older jobs with missing chapter hashes", () => {
    expect(ProofreadJobSchema.parse(legacyJob).chapterHashes).toEqual({});
  });
  it("preserves existing chapter hashes", () => {
    const chapterHashes = { "chapter-1": "hash1", "chapter-2": "hash2" };
    expect(ProofreadJobSchema.parse({ ...legacyJob, chapterHashes }).chapterHashes).toEqual(chapterHashes);
  });
  it("rejects malformed chapter hashes", () => {
    expect(ProofreadJobSchema.safeParse({ ...legacyJob, chapterHashes: { "chapter-1": 123 } }).success).toBe(false);
  });
});
