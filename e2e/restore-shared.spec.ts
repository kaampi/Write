import { expect, test } from "./helpers";

type TestBook = { id: string; title: string };

/** A small manuscript with one empty chapter; every other field takes the schema's default when it is imported. */
function makeBook(title: string): TestBook & Record<string, unknown> {
  return {
    id: `book-${title.toLowerCase().replace(/\W+/g, "-")}`,
    title,
    voice: "",
    facts: [],
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    chapters: [{ id: "chapter-1", title: "Chapter 1", brief: "", summary: "", prose: "", revisions: [], sequence_index: 0, context_refs: [] }]
  };
}

/** A manuscript backup file as Write writes it (kind and format 2); the importer derives the rest from `book`. */
function backupOf(book: TestBook): string {
  return JSON.stringify({ kind: "storybook-ai.manuscript", format: 2, exportedAt: "2026-01-01T00:00:00.000Z", note: "", book });
}

/** Marks a book as shared with kaampi Comic in the same device-local store the Core panel writes to. */
async function shareWithComic(page: import("@playwright/test").Page, bookId: string): Promise<void> {
  await page.evaluate(async (id) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("storybook-core-sharing", 1);
      open.onupgradeneeded = () => {
        if (!open.result.objectStoreNames.contains("choices")) open.result.createObjectStore("choices", { keyPath: "bookId" });
      };
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const tx = open.result.transaction("choices", "readwrite");
        tx.objectStore("choices").put({ bookId: id, readers: ["comic"], pending: false, token: "seeded" });
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, bookId);
}

async function importBackup(page: import("@playwright/test").Page, file: string): Promise<void> {
  await page.getByRole("button", { name: "Files", exact: true }).click();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("menuitem", { name: "Import a backup…" }).click()]);
  await chooser.setFiles(file);
}

test.describe("replacing a manuscript with an older backup", () => {
  test("asks the plain question when the manuscript is private", async ({ page }, testInfo) => {
    const book = makeBook("Private Night");
    const file = testInfo.outputPath("private.json");
    await (await import("node:fs/promises")).writeFile(file, backupOf(book));
    await page.goto("/");
    await importBackup(page, file); // new book: nothing to replace, no question
    await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveValue("Private Night");
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click(); // the first-time Handbook

    const messages: string[] = [];
    page.on("dialog", (dialog) => { messages.push(dialog.message()); void dialog.dismiss(); });
    await importBackup(page, file);
    await expect.poll(() => messages.length).toBe(1);
    expect(messages[0]).toBe("Replace “Private Night” with this backup? Anything written since that backup will be lost.");
  });

  test("asks first, naming who sees it, when the manuscript is shared; cancelling changes nothing", async ({ page }, testInfo) => {
    const older = makeBook("Shared Night");
    const file = testInfo.outputPath("shared.json");
    await (await import("node:fs/promises")).writeFile(file, backupOf(older));
    await page.goto("/");
    await importBackup(page, file);
    await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveValue("Shared Night");
    await shareWithComic(page, older.id);

    // Write something newer than the backup.
    await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    await page.locator('[role="textbox"][contenteditable="true"]').click();
    await page.keyboard.type("Newer than the backup.");
    await page.waitForTimeout(1200);

    const messages: string[] = [];
    page.on("dialog", (dialog) => { messages.push(dialog.message()); void dialog.dismiss(); });
    await importBackup(page, file);
    await expect.poll(() => messages.length).toBe(1);
    expect(messages[0]).toContain("“Shared Night” is shared with kaampi Comic");
    expect(messages[0]).toContain("the restored version will be sent to them");

    // Cancelled: the newer text is still there.
    await expect(page.locator('[role="textbox"][contenteditable="true"]')).toContainText("Newer than the backup.");
  });
});
