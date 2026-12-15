import { expect, it } from "vitest";
import { createBook, touch, type Book } from "@core/BookSchema";
import { parseExtractorPayload } from "@core/extractFacts";
import { applyAuthorDraft, applyExtractorDrafts } from "@core/ConsistencyGate";
import { renameEntityLabel } from "@core/renameEntity";
import { applyMerge } from "@core/mergeEntities";
import { deleteEntity } from "@core/deleteEntity";
import { seriesFactDrafts } from "@core/seriesImport";
import { slugify } from "@core/ids";

// PROBE (förutsättningsprov, docs/etapp-bestandigt-kort-id.md avsnitt 9). Syntetisk data. Skriver utfallet med console.log.
const cards = (b: Book) => [...new Set(b.facts.map((f) => `${f.entity_ref}|${f.entity_label}`))];
const author = (b: Book, label: string, predicate: any, value: string) =>
  touch(b, { facts: applyAuthorDraft(b.facts, { entity_ref: slugify(label), entity_label: label, predicate, value }, 0) });
const extract = (b: Book, rows: object[]) =>
  touch(b, { facts: applyExtractorDrafts(b.facts, parseExtractorPayload(JSON.stringify({ facts: rows })), 1) });

it("P1: Åsa och Asa (två personer)", () => {
  let b = createBook("P1");
  b = author(b, "Åsa", "core.identity", "baker");
  b = extract(b, [{ entity_label: "Asa", predicate: "core.identity", value: "smith" }, { entity_label: "Asa", predicate: "core.trait", value: "green" }]);
  console.log("P1 cards:", JSON.stringify(cards(b)));
  console.log("P1 facts:", JSON.stringify(b.facts.map((f) => [f.entity_ref, f.entity_label, f.predicate, f.value, f.status])));
  expect(true).toBe(true);
});

it("P2: omdöpt kort, sedan nytt kort med det gamla namnet", () => {
  let b = createBook("P2");
  b = author(b, "Anna", "core.identity", "baker");
  b = touch(b, { facts: renameEntityLabel(b.facts, "anna", "Annika") });
  b = extract(b, [{ entity_label: "Anna", predicate: "core.identity", value: "smith" }, { entity_label: "Anna", predicate: "core.trait", value: "green" }]);
  console.log("P2 cards:", JSON.stringify(cards(b)));
  console.log("P2 facts:", JSON.stringify(b.facts.map((f) => [f.entity_ref, f.entity_label, f.predicate, f.value, f.status])));
  expect(true).toBe(true);
});

function mergeBook(): Book {
  let b = createBook("P3");
  b = author(b, "Kael", "core.identity", "captain");
  b = author(b, "Kael", "core.trait", "grey");
  b = author(b, "Captain Kael", "core.identity", "pilot");
  b = author(b, "Mira", "core.identity", "doctor");
  // claim made by the card that will be merged away
  b = touch(b, { facts: b.facts.concat({ ...b.facts.find((f) => f.entity_ref === "mira")!, id: "claim-1", predicate: "core.identity", value: "spy", confidence: "unconfirmed", claimed_by_ref: "captain-kael", claimed_by_label: "Captain Kael" }) });
  return touch(b, {
    hidden_entities: ["captain-kael"],
    entity_tracking: [{ entity_ref: "kael", aliases: ["K"], exclusions: [] }, { entity_ref: "captain-kael", aliases: ["Cap"], exclusions: [] }],
    event_profiles: [{ entity_ref: "ball", participants: ["kael", "captain-kael", "mira"], tags: [] } as any]
  });
}

it("P3: sammanslagning, vad händer med varje tabell", () => {
  const b = mergeBook();
  const merged = applyMerge(b, { refs: ["kael", "captain-kael"], winnerRef: "kael", finalLabel: "Kael", choices: [] });
  console.log("P3 cards:", JSON.stringify(cards(merged)));
  console.log("P3 claimed_by_ref efter merge:", JSON.stringify(merged.facts.filter((f) => f.claimed_by_ref).map((f) => [f.claimed_by_ref, f.claimed_by_label])));
  console.log("P3 hidden:", JSON.stringify(merged.hidden_entities), "tracking:", JSON.stringify(merged.entity_tracking));
  console.log("P3 event participants:", JSON.stringify(merged.event_profiles.map((p) => p.participants)));
  console.log("P3 fakta (id/ref/pred/värde/superseded):", JSON.stringify(merged.facts.map((f) => [f.entity_ref, f.predicate, f.value, !!f.superseded_by])));
  expect(true).toBe(true);
});

it("P3b: ångra: går det att återställa de berörda raderna ur ett före-ögonblick?", () => {
  const before = mergeBook();
  const merged = applyMerge(before, { refs: ["kael", "captain-kael"], winnerRef: "kael", finalLabel: "Kael", choices: [] });
  // ångerpost = före-raderna för de berörda korten
  const touched = new Set(["kael", "captain-kael"]);
  const snapshot = before.facts.filter((f) => touched.has(f.entity_ref));
  const restoredFacts = merged.facts.filter((f) => !touched.has(f.entity_ref) && !snapshot.some((s) => s.id === f.id)).concat(snapshot);
  const idsBefore = new Set(before.facts.map((f) => f.id));
  const idsAfter = new Set(restoredFacts.map((f) => f.id));
  console.log("P3b ids bevarade:", [...idsBefore].every((id) => idsAfter.has(id)), "samma antal:", idsBefore.size === idsAfter.size);
  console.log("P3b alias efter merge (ska tas bort vid ångra):", JSON.stringify(merged.entity_tracking));
  expect(true).toBe(true);
});

it("P4: radera kort: vad händer med claimed_by_ref och andra kors referenser", () => {
  const b = deleteEntity(mergeBook(), "captain-kael");
  console.log("P4 claimed_by_ref kvar:", JSON.stringify(b.facts.filter((f) => f.claimed_by_ref).map((f) => [f.claimed_by_ref, f.claimed_by_label])));
  console.log("P4 event participants:", JSON.stringify(b.event_profiles.map((p) => p.participants)));
  expect(true).toBe(true);
});

it("P5: serieimport: föregående boks 'Åsa' mot en annan person 'Asa' i den nya boken", () => {
  let b = createBook("Book 2");
  b = author(b, "Asa", "core.identity", "smith");
  const manuscript: any = { bible: [{ kind: "character", entities: [{ entity_ref: "asa", name: "Åsa", facts: [{ predicate: "core.identity", value: "baker" }, { predicate: "core.trait", value: "blue" }] }] }] };
  const drafts = seriesFactDrafts(manuscript, new Set(["asa"]));
  b = touch(b, { facts: applyExtractorDrafts(b.facts, drafts, 0, undefined, undefined, "series") });
  console.log("P5 drafts:", JSON.stringify(drafts.map((d) => [d.entity_ref, d.entity_label])));
  console.log("P5 facts:", JSON.stringify(b.facts.map((f) => [f.entity_ref, f.entity_label, f.predicate, f.value, f.status])));
  expect(true).toBe(true);
});

it("P6: serieimport: samma person, ny bok har kortet under annan nyckel (väg A: asa-2)", () => {
  let b = createBook("Book 2");
  b = touch(b, { facts: applyAuthorDraft(b.facts, { entity_ref: "asa-2", entity_label: "Asa", predicate: "core.identity", value: "smith" }, 0) });
  const manuscript: any = { bible: [{ kind: "character", entities: [{ entity_ref: "asa", name: "Asa", facts: [{ predicate: "core.trait", value: "blue" }] }] }] };
  const drafts = seriesFactDrafts(manuscript, new Set(["asa"]));
  b = touch(b, { facts: applyExtractorDrafts(b.facts, drafts, 0, undefined, undefined, "series") });
  console.log("P6 cards:", JSON.stringify(cards(b)));
  expect(true).toBe(true);
});
