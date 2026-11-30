import { createBook, expect, test } from "./helpers";
import type { Page } from "@playwright/test";

async function openNotes(page: Page) {
  await createBook(page, "Private notes test");
  await page.getByRole("button", { name: "New character" }).click();
  const card = page.getByRole("dialog");
  await card.getByRole("textbox", { name: "Name", exact: true }).fill("Emma");
  await card.getByRole("textbox", { name: "The claim, in one line" }).fill("Emma is a smuggler.");
  await card.getByRole("button", { name: "Lock into Story Bible" }).click();
  await expect(card.getByText("Emma is a smuggler.")).toBeVisible();
  await page.getByRole("button", { name: "Personal notes", exact: true }).click();
  const notes = page.locator("dialog.private-notes-modal");
  await expect(notes).toBeVisible();
  return notes;
}

test("private notes survive immediate close and reload; Escape does not close", async ({ page }) => {
  const notes = await openNotes(page);
  await notes.getByRole("textbox").fill("Private last character Z");
  await page.keyboard.press("Escape");
  await expect(notes).toBeVisible();
  await notes.getByRole("button", { name: "Close", exact: true }).click();
  await expect(notes).not.toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Emma: Personal notes (contains a note)", exact: true }).click();
  await expect(notes.getByRole("textbox")).toHaveText("Private last character Z");
});

test("private notes retain text and permit retry after a failed database write", async ({ page }) => {
  const notes = await openNotes(page);
  // Abort actual write transactions rather than mocking the editor's callback.
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<IDBObjectStore["put"]>) {
      const request = original.apply(this, args);
      if (this.name === "books") this.transaction.abort();
      return request;
    };
    (window as Window & { restoreNoteTestPut?: () => void }).restoreNoteTestPut = () => {
      IDBObjectStore.prototype.put = original;
    };
  });
  await notes.getByRole("textbox").fill("Keep this on failure");
  await notes.getByRole("button", { name: "Close", exact: true }).click();
  await expect(notes.getByRole("alert")).toContainText("Could not save your notes");
  await expect(notes.getByRole("textbox")).toHaveText("Keep this on failure");
  await page.evaluate(() => (window as Window & { restoreNoteTestPut?: () => void }).restoreNoteTestPut?.());
  await notes.getByRole("button", { name: "Close", exact: true }).click();
  await expect(notes).not.toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Emma: Personal notes (contains a note)", exact: true }).click();
  await expect(notes.getByRole("textbox")).toHaveText("Keep this on failure");
});

test("private note HTML retains supported formatting but removes active markup", async ({ page }) => {
  const notes = await openNotes(page);
  await notes.getByRole("textbox").evaluate((element) => {
    const inert = document.createElement("template");
    inert.innerHTML = '<p onclick="void 0"><b>Safe</b><i> italic</i></p><ul><li>List</li></ul><font size="5">Large</font><script>PRIVATE_SCRIPT</script><span style="font-weight:bold;position:fixed">Bold</span><a href="javascript:void(0)">Link text</a>';
    // This fixture contains no executable payload; test the sanitization boundary on save.
    element.replaceChildren(inert.content.cloneNode(true));
    element.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await notes.getByRole("button", { name: "Close", exact: true }).click();
  await expect(notes).not.toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Emma: Personal notes (contains a note)", exact: true }).click();
  const editor = notes.getByRole("textbox");
  await expect(editor.locator("b")).toHaveText("Safe");
  await expect(editor.locator("i")).toContainText("italic");
  await expect(editor.locator("li")).toHaveText("List");
  await expect(editor.locator('font[size="5"]')).toHaveText("Large");
  await expect(editor.locator("script, a, [onclick]")).toHaveCount(0);
  await expect(editor).not.toContainText("PRIVATE_SCRIPT");
  await expect(editor).toContainText("Link text");
  await expect(editor.locator("span")).not.toHaveAttribute("style", /position/);
});
