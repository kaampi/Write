import { createBinaryModuleFromUrl, LocalLinter } from "harper.js";
import wasmUrl from "@harper-assets/harper_wasm_bg.wasm?url";
import { analyzeWithHarper, useHarperDialect } from "./harperAnalysis";
import type { HarperDialectName } from "./harperDialect";

// LocalLinter is intentionally local to this worker, never the editor thread.
// This also avoids WorkerLinter deserializing WASM-backed objects on the UI thread.
const binary = createBinaryModuleFromUrl(new URL(wasmUrl, self.location.href).href, "full");
const linter = new LocalLinter({ binary });
let dialect: HarperDialectName = "American"; // what a new LocalLinter checks against
let queue = Promise.resolve();
self.onmessage = (event: MessageEvent<{ id: number; text: string; dialect?: HarperDialectName }>) => {
  const { id, text } = event.data;
  const wanted = event.data.dialect ?? "American";
  queue = queue.then(async () => {
    try {
      dialect = await useHarperDialect(linter, wanted, dialect);
      self.postMessage({ id, diagnostics: await analyzeWithHarper(linter, text) });
    }
    catch (error) { self.postMessage({ id, error: error instanceof Error ? error.message : "Harper analysis failed" }); }
  });
};
