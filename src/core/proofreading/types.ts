import type { TextSpan } from "../textSpan";

/** All public positions use JavaScript UTF-16 offsets, never engine offsets. */
export type ProofreadingSnapshot = {
  documentId: string;
  revision: number;
  text: string;
};

export type ProofreadingDiagnostic = {
  id: string;
  rule: string;
  category: "spelling" | "grammar" | "style";
  message: string;
  span: TextSpan;
  replacements: string[];
};

export interface ProofreadingEngine {
  analyze(snapshot: ProofreadingSnapshot): Promise<ProofreadingDiagnostic[]>;
  dispose(): Promise<void>;
}

export function sameProofreadingSnapshot(a: ProofreadingSnapshot, b: ProofreadingSnapshot): boolean {
  return a.documentId === b.documentId && a.revision === b.revision && a.text === b.text;
}
