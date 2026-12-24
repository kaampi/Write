import { createBook, expect, test } from "./helpers";

async function lastBookId(page: import("@playwright/test").Page): Promise<string> {
  return page.evaluate(() => localStorage.getItem("storybook-ai.last-book") ?? "");
}

test("a start that never finished opening a book does not open it again by itself, and it can be opened anyway", async ({ page }) => {
  await createBook(page, "The Order");
  const id = await lastBookId(page);
  expect(id).not.toBe("");
  // Let the normal start settle first; the marker is gone once the book has been open for a few seconds.
  await expect.poll(() => page.evaluate(() => localStorage.getItem("storybook-ai.opening-book")), { timeout: 8000 }).toBeNull();

  // Pretend the previous start froze while opening it: the marker was written and never cleared.
  // (Set once, before the next page load: a normal reload would clear it itself when the window hides.)
  await page.addInitScript((bookId) => {
    if (sessionStorage.getItem("guard-test-armed")) return;
    sessionStorage.setItem("guard-test-armed", "1");
    localStorage.setItem("storybook-ai.opening-book", JSON.stringify({ id: bookId, at: Date.now() }));
  }, id);
  await page.reload();

  const notice = page.locator(".start-guard-notice");
  await expect(notice).toContainText("Last time, kaampi Write did not finish starting while it opened “The Order”");
  await expect(notice).toContainText("Your manuscript has not been changed");
  await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveCount(0);
  // The manuscript is still on the shelf, untouched.
  await expect(page.getByText("The Order").first()).toBeVisible();

  await notice.getByRole("button", { name: "Open it anyway" }).click();
  await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveValue("The Order");
  await expect(page.locator(".start-guard-notice")).toHaveCount(0);

  // And a normal restart after that opens it as usual (the marker is cleared once it has been open for a few seconds).
  await expect.poll(() => page.evaluate(() => localStorage.getItem("storybook-ai.opening-book")), { timeout: 8000 }).toBeNull();
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveValue("The Order");
});

test("a normal start leaves no marker behind and the app reopens on the last book", async ({ page }) => {
  await createBook(page, "Quiet start");
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveValue("Quiet start");
  await expect.poll(() => page.evaluate(() => localStorage.getItem("storybook-ai.opening-book")), { timeout: 8000 }).toBeNull();
  await expect(page.locator(".start-guard-notice")).toHaveCount(0);
});
