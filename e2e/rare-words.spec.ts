import { createBook, expect, test } from "./helpers";

async function setProseLanguage(page: import("@playwright/test").Page, language: string): Promise<void> {
  await page.getByRole("button", { name: "Manuscript settings" }).click();
  await page.getByLabel("Prose language", { exact: true }).fill(language);
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();
}

const rareToggle = (page: import("@playwright/test").Page) => page.getByRole("button", { name: /rare (on|off)/i });

test("'uncommon words' works for English and for an unspecified language", async ({ page }) => {
  await createBook(page, "Words");
  await expect(rareToggle(page)).toBeEnabled();
  await setProseLanguage(page, "English");
  await expect(rareToggle(page)).toBeEnabled();
});

test("'uncommon words' is switched off, with a reason, for a manuscript in a language without a word list", async ({ page }) => {
  await createBook(page, "Ord");
  await setProseLanguage(page, "Svenska");
  await expect(rareToggle(page)).toBeDisabled();
  await expect(rareToggle(page)).toHaveAttribute("title", /needs a word list/i);
  // Back to English: available again.
  await setProseLanguage(page, "English");
  await expect(rareToggle(page)).toBeEnabled();
});
