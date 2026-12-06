import { createBook, expect, test, writeProse } from "./helpers";

const BRITISH = "The colour of the harbour made me organise my thoughts.";

/** How many passages the live proofreader has marked in the editor (CSS Custom Highlight API). */
async function marked(page: import("@playwright/test").Page): Promise<number> {
  return page.evaluate(() => {
    let count = 0;
    (CSS.highlights.get("harper") as Set<Range> | undefined)?.forEach(() => (count += 1));
    return count;
  });
}

async function setProseLanguage(page: import("@playwright/test").Page, language: string): Promise<void> {
  await page.getByRole("button", { name: "Manuscript settings" }).click();
  await page.getByLabel("Prose language", { exact: true }).fill(language);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("storybook.harper.enabled", "true"));
});

test("an American-English manuscript gets British spellings marked", async ({ page }) => {
  await createBook(page, "Colour");
  await setProseLanguage(page, "English");
  await writeProse(page, BRITISH);
  await expect.poll(() => marked(page), { timeout: 15_000 }).toBeGreaterThan(0);
});

test("a British-English manuscript does not mark British spellings", async ({ page }) => {
  await createBook(page, "Colour");
  await setProseLanguage(page, "British English");
  await writeProse(page, BRITISH);
  // Give the checker time to run, then confirm it found nothing to mark.
  await page.waitForTimeout(4_000);
  expect(await marked(page)).toBe(0);
});

test("changing the manuscript language to British clears the marks without retyping", async ({ page }) => {
  await createBook(page, "Colour");
  await setProseLanguage(page, "English");
  await writeProse(page, BRITISH);
  await expect.poll(() => marked(page), { timeout: 15_000 }).toBeGreaterThan(0);
  await setProseLanguage(page, "British English");
  // The marks are cleared for a moment while the text is re-checked, so wait for the re-check to finish
  // before asserting; otherwise an unchanged American result would pass during that gap.
  await page.waitForTimeout(4_000);
  expect(await marked(page)).toBe(0);
});
