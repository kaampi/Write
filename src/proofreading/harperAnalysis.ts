import { Dialect, type Linter } from "harper.js";
import type { HarperDialectName } from "./harperDialect";
import { validUtf16Span } from "@core/proofreading/positions";
import type { ProofreadingDiagnostic } from "@core/proofreading/types";

/** Harper 3.2.0 exposes UTF-16 spans (verified against real WASM), not Rust
 * scalar offsets. Keep WASM objects inside the worker and release them here. */
export async function analyzeWithHarper(linter: Linter, text: string): Promise<ProofreadingDiagnostic[]> {
  const groups = await linter.organizedLints(text, { language: "plaintext", dedup: false });
  const result: ProofreadingDiagnostic[] = [];
  try {
    for (const [rule, lints] of Object.entries(groups)) {
      for (const lint of lints) {
        const rawSpan = lint.span();
        const span = { start: rawSpan.start, end: rawSpan.end };
        rawSpan.free();
        const problem = lint.get_problem_text();
        if (!validUtf16Span(text, span) || text.slice(span.start, span.end) !== problem) {
          throw new Error("Harper returned an incompatible text span");
        }
        const suggestions = lint.suggestions();
        const replacements: string[] = [];
        try {
          for (const suggestion of suggestions) {
            const kind = suggestion.kind();
            const replacement = suggestion.get_replacement_text();
            // Replace=0, Remove=1, InsertAfter=2 in the pinned Harper API.
            if (kind === 0) replacements.push(replacement);
            else if (kind === 1) replacements.push("");
            else if (kind === 2) replacements.push(problem + replacement);
          }
        } finally { for (const suggestion of suggestions) suggestion.free(); }
        const kind = lint.lint_kind();
        result.push({
          id: `${rule}:${span.start}:${span.end}`, rule, span,
          category: kind === "Spelling" || kind === "Typo" ? "spelling" :
            ["Style", "Readability", "Enhancement", "WordChoice"].includes(kind) ? "style" : "grammar",
          message: lint.message(), replacements: [...new Set(replacements)]
        });
      }
    }
  } finally { for (const lints of Object.values(groups)) for (const lint of lints) lint.free(); }
  return result;
}

/**
 * Switches `linter` to `name` and returns the dialect now in effect, doing
 * nothing when `current` is already that dialect. `current` is what the caller
 * last set (a new linter starts as American).
 */
export async function useHarperDialect(linter: Linter, name: HarperDialectName, current: HarperDialectName): Promise<HarperDialectName> {
  if (name === current) return current;
  await linter.setDialect(Dialect[name]);
  return name;
}
