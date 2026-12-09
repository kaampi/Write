import { readFileSync } from "node:fs";
import { expect, test } from "./helpers";

/** Puts a row straight into the manuscripts store, the way an older or damaged save could have left it. */
async function putRawRow(page: import("@playwright/test").Page, row: Record<string, unknown>): Promise<void> {
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("storybook-ai");
      open.onsuccess = () => {
        const tx = open.result.transaction("books", "readwrite");
        tx.objectStore("books").put(value);
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
  }, row);
}

test("an unreadable manuscript is shown on the shelf and a raw copy can be exported", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No manuscripts yet.")).toBeVisible();
  const damaged = {
    id: "damaged-book-0001",
    title: "The Order",
    chapters: "not-a-list",
    future_field: { keep: "me" }
  };
  await putRawRow(page, damaged);
  await page.reload();

  await expect(page.getByRole("heading", { name: "1 manuscript could not be read" })).toBeVisible();
  await expect(page.getByText("No manuscripts yet.")).toHaveCount(0);
  await expect(page.getByText("The Order")).toBeVisible();
  await expect(page.getByText("nothing has been deleted or changed", { exact: false })).toBeVisible();

  // Chromium's save picker would block the download, as in the other export tests.
  await page.evaluate(() => { delete (window as unknown as Record<string, unknown>).showSaveFilePicker; });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export raw copy" }).click()
  ]);
  expect(download.suggestedFilename()).toBe("kaampi-write-unreadable-damaged-.json");
  const path = await download.path();
  const saved = JSON.parse(readFileSync(path, "utf8")) as { kind: string; row: Record<string, unknown> };
  expect(saved.kind).toBe("kaampi-write.unreadable-manuscript-row");
  // The exported row is the stored one, byte for byte, including fields this version does not know.
  expect(saved.row).toEqual(damaged);

  // Nothing was removed: the record survives a reload and is still listed.
  await page.reload();
  await expect(page.getByRole("heading", { name: "1 manuscript could not be read" })).toBeVisible();
});

test("an unreadable series is shown on the shelf and a raw copy can be exported", async ({ page }) => {
  await page.goto("/");
  const damaged = { id: "damaged-series-0001", title: 42, future_field: { keep: "me" } };
  await page.evaluate(async (value) => {
    await new Promise<void>((resolve, reject) => {
      const open = indexedDB.open("storybook-ai");
      open.onsuccess = () => {
        const tx = open.result.transaction("series", "readwrite");
        tx.objectStore("series").put(value);
        tx.oncomplete = () => { open.result.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      open.onerror = () => reject(open.error);
    });
  }, damaged);
  await page.reload();

  await expect(page.getByRole("heading", { name: "1 series could not be read" })).toBeVisible();
  await expect(page.getByText("No manuscripts yet.")).toHaveCount(0);
  await page.evaluate(() => { delete (window as unknown as Record<string, unknown>).showSaveFilePicker; });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export raw copy" }).click()
  ]);
  expect(download.suggestedFilename()).toBe("kaampi-write-unreadable-series-damaged-.json");
  const saved = JSON.parse(readFileSync(await download.path(), "utf8")) as { kind: string; row: Record<string, unknown> };
  expect(saved.kind).toBe("kaampi-write.unreadable-series-row");
  expect(saved.row).toEqual(damaged);

  await page.reload();
  await expect(page.getByRole("heading", { name: "1 series could not be read" })).toBeVisible();
});
