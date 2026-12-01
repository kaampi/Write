> Historical recovery documentation from the November 2026 prototype. The current W-003B branch restores the standalone engine and tests first. Editor integration and all current-platform acceptance tests remain pending. The old dependency upgrades are not part of this restoration.

# Harper integration: stages 1–2

Status: the chapter and synopsis editors now load Harper on demand for English manuscripts when enabled in Settings. The native editor and local worker fixture checks below predate this integration.

## Verified on 2026-11-17

- User installed and pinned harper.js 3.2.0; its installed dependency is fflate 0.8.3.
- TypeScript checking passed.
- Seven unit tests passed, including two tests using the actual Harper WASM engine.
- Harper 3.2.0 returns UTF-16 spans correctly after emoji and combining characters.
  Do NOT apply scalarSpanToUtf16 to this version's output.
- Repeated occurrences are returned with dedup disabled, in plaintext parser mode.
- Isolated Vite production build passes. It emits a separate 20,624,501-byte WASM
  asset (approximately 8.49 MB gzip), a 148.84 kB worker and a 1.50 kB lazy adapter.
- The installed esbuild works for this build despite npm's pending-script warning.

## Architecture

HarperEngine creates a Vite module worker on its first analysis request. The worker
runs harper.js LocalLinter and returns plain diagnostic objects, releasing the
WASM lint, span and suggestion objects. Neither WASM nor Harper is imported by
the UI thread. This avoids the pinned WorkerLinter's main-thread WASM serializer.
The adapter handles worker errors, request timeouts and disposal. The live-analysis
scheduler (debounce, language gating and latest-revision wins) belongs to stage 3.

Vite needs worker.format = es because Harper uses module chunks. All production
worker/WASM URLs in the inspected build are local asset references. Vite warns
about the package's Node-only fs import; the browser path does not use that branch.
Actual browser and WebView2 execution remains a required verification gate.

The engine-neutral correction foundation retains document/revision identity and
before/after text, formatting and note anchors. DOM range mapping does not mutate
text or selection and handles normalized whitespace. Native corrections are
conservative: mixed styles, paragraph-spanning edits, zero-width insertions and
structural markers are rejected. There is no innerHTML replacement fallback.

## Reproduce

```powershell
npm.cmd run typecheck
node node_modules/vitest/vitest.mjs run tests/core/proofreading.test.ts tests/core/harper.test.ts --config vite.proofreading.config.ts --pool=threads --maxWorkers=1
node node_modules/vite/bin/vite.js --config vite.proofreading.config.ts --host 127.0.0.1
```

Open http://127.0.0.1:5176/tests/browser/proofreading.html. The two buttons run
native editor tests and a real lazy-loaded Harper worker test, using synthetic
text only. The fixture is separate from the app and does not touch manuscripts.

```powershell
node node_modules/vite/bin/vite.js build --config vite.proofreading.config.ts
node node_modules/vite/bin/vite.js preview --config vite.proofreading.config.ts --host 127.0.0.1
```

The separate build goes to dist/proofreading-prototype. The prototype config uses
preserveSymlinks to avoid native realpath failures in this Windows execution
sandbox. The normal application's resolve configuration has not changed.

## Remaining verification gates

1. The user reports 5/5 native browser fixture tests passed, including correction,
   formatting and native undo/redo. The Harper worker initially received HTML
   instead of WASM in development: the package binary helper's relative URL was
   resolved against Vite's optimized dependency location. The worker now imports
   the actual WASM asset with an explicit Vite alias and ?url. The user subsequently
   reported PASS for the local worker (978 ms cold), returning the expected AnA
   correction. This verifies the development fixture, not the installed app.
2. Verify the built fixture with external networking unavailable; inspect resource
   requests and measure cold/warm worker initialization and long-chapter latency.
3. Test the installed Tauri/WebView2 build before activating the integration.
4. Integrate correction transactions with ProseCanvas's actual React update path,
   atomically committing text and metadata. Suppress its ordinary input commit
   during applyNativeCorrection. Restore matching metadata on native undo/redo
   with a new monotonic revision. Snapshots alone are not an undo manager.
5. Exercise consecutive corrections, intervening typing, IME, chapter switches,
   and notes inside edited words. Handle unexpected native text by reading the
   actual DOM, never committing the expected result after a failed edit.
6. Review bundled upstream JavaScript, Rust and dictionary resource notices before
   distribution. Copies of the installed Harper Apache license and fflate MIT
   license and an attribution file are in public/ and follow the build.

## Installation warnings

Registry access became available on 2026-11-18. See security-upgrade.md for the
dependency changes and remaining findings. The successful Vite build verifies
the current esbuild binary is functional; it is not a security audit.

## Release candidate safety restriction (2026-12-01)

Harper diagnostics remain available in documents containing placeholders or
Darlings, but replacement buttons are withheld for the entire anchored document.
A correction before an anchor can shift it, and native undo has not yet been
verified to restore anchor metadata atomically. This is a conservative temporary
restriction, not completion of the correction-transaction milestone. Existing
mixed-format, structural-marker and zero-width restrictions remain. Corrections
are also blocked during IME composition. Final browser and installed WebView2
verification is still required, including formatting, undo/redo and offline use.
