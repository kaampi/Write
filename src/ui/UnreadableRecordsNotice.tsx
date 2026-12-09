import React, { useEffect, useState } from "react";
import type { UnreadableRecord } from "@persistence/Repository";
import { count, format, useLocale } from "./i18n";
import type { CountCopy } from "./i18n/format";

type Props = {
  /** Reloaded whenever `reloadKey` changes. */
  list: () => Promise<UnreadableRecord[]>;
  exportRecord: (id: string) => Promise<"saved" | "download-started" | "cancelled" | "missing">;
  reloadKey: unknown;
  title: CountCopy;
  lede: string;
  /** Reports whether anything unreadable is shown, so the empty-shelf text can step aside. */
  onCount?: (n: number) => void;
};

/** Lists stored records that fail the schema and offers a raw, unparsed export. Never deletes or repairs. */
export function UnreadableRecordsNotice({ list, exportRecord, reloadKey, title, lede, onCount }: Props) {
  const { messages: m } = useLocale();
  const [records, setRecords] = useState<UnreadableRecord[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    void list()
      .then((rows) => { if (!cancelled) { setRecords(rows); onCount?.(rows.length); } })
      .catch(() => { if (!cancelled) { setRecords([]); onCount?.(0); } });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list, reloadKey]);
  if (records.length === 0) return null;
  const heading = count(records.length, title);
  return (
    <section className="unreadable-manuscripts" role="region" aria-label={heading}>
      <h3>{heading}</h3>
      <p>{lede}</p>
      <ul>
        {records.map((record) => (
          <li key={record.id}>
            <strong>{record.title ?? m.home.unreadable.untitled}</strong> <code>{record.id.slice(0, 8)}</code>
            <div>{format(m.home.unreadable.problem, { issues: record.issues })}</div>
            <button
              type="button"
              onClick={() => {
                void exportRecord(record.id).then((result) =>
                  setNotes((current) => ({
                    ...current,
                    [record.id]: result === "missing" ? m.home.unreadable.missing : result === "cancelled" ? "" : m.home.unreadable.exported
                  }))
                );
              }}
            >
              {m.home.unreadable.export}
            </button>{" "}
            {notes[record.id] ? <span role="status">{notes[record.id]}</span> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}
