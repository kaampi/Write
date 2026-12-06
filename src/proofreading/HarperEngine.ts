import type { ProofreadingDiagnostic, ProofreadingEngine, ProofreadingSnapshot } from "@core/proofreading/types";
import type { HarperDialectName } from "./harperDialect";

/** Import this module dynamically when the user first enables English checking.
 * Construction is cheap: even the worker is created only on the first analysis.
 */
export class HarperEngine implements ProofreadingEngine {
  private worker: Worker | undefined;
  private disposed = false;
  private sequence = 0;
  private dialect: HarperDialectName = "American";
  private pending = new Map<number, { resolve: (value: ProofreadingDiagnostic[]) => void; reject: (reason: Error) => void; timer: ReturnType<typeof setTimeout> }>();

  /** Which English to check against; sent with every request, so changing it takes effect on the next analysis. */
  setDialect(dialect: HarperDialectName): void {
    this.dialect = dialect;
  }

  analyze(snapshot: ProofreadingSnapshot): Promise<ProofreadingDiagnostic[]> {
    if (this.disposed) return Promise.reject(new Error("Harper engine is disposed"));
    if (!this.worker) {
      this.worker = new Worker(new URL("./harper.worker.ts", import.meta.url), { type: "module" });
      this.worker.onmessage = (event: MessageEvent<{ id: number; diagnostics?: ProofreadingDiagnostic[]; error?: string }>) => {
        const request = this.pending.get(event.data.id);
        if (!request) return;
        this.pending.delete(event.data.id);
        clearTimeout(request.timer);
        if (event.data.error) request.reject(new Error(event.data.error));
        else if (event.data.diagnostics) request.resolve(event.data.diagnostics);
        else request.reject(new Error("Invalid Harper response"));
      };
      this.worker.onerror = () => this.stop(new Error("Harper worker failed to load or run"));
      this.worker.onmessageerror = () => this.stop(new Error("Harper worker response could not be read"));
    }
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => this.stop(new Error("Harper analysis timed out")), 30_000);
      this.pending.set(id, { resolve, reject, timer });
      try { this.worker!.postMessage({ id, text: snapshot.text, dialect: this.dialect }); }
      catch (error) { this.stop(error instanceof Error ? error : new Error("Harper request failed")); }
    });
  }

  private stop(error: Error): void {
    this.worker?.terminate();
    this.worker = undefined;
    for (const request of this.pending.values()) { clearTimeout(request.timer); request.reject(error); }
    this.pending.clear();
  }

  async dispose(): Promise<void> {
    this.disposed = true;
    this.stop(new Error("Harper engine is disposed"));
  }
}
