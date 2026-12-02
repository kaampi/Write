import { z } from "zod";

/** Author-only rich text. Never feed this side table to prompts or fact extraction. */
export const EntityPrivateNoteSchema = z.object({
  entity_ref: z.string().min(1),
  html: z.string()
});
export type EntityPrivateNote = z.infer<typeof EntityPrivateNoteSchema>;

export function privateNoteFor(notes: EntityPrivateNote[], ref: string): string {
  return notes.find((note) => note.entity_ref === ref)?.html ?? "";
}

export function setPrivateNote(notes: EntityPrivateNote[], ref: string, html: string): EntityPrivateNote[] {
  const others = notes.filter((note) => note.entity_ref !== ref);
  return html ? [...others, { entity_ref: ref, html }] : others;
}

/** Preserve all notes when cards merge, with the winner's note first. */
export function mergePrivateNotes(notes: EntityPrivateNote[], refs: string[], winner: string): EntityPrivateNote[] {
  const ordered = [winner, ...refs.filter((ref) => ref !== winner)];
  const html = ordered.map((ref) => privateNoteFor(notes, ref)).filter(Boolean).join("<p><br></p>");
  return setPrivateNote(notes.filter((note) => !refs.includes(note.entity_ref)), winner, html);
}
