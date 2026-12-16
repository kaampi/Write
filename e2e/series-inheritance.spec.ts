import { createBook, expect, test } from "./helpers";

test("a new book in a series shows the series canon in its Story Bible, read-only and marked", async ({ page }) => {
  page.on("dialog", (dialog) => void dialog.accept());
  await createBook(page, "Book One");

  // A card with a locked fact in the first book, then a series made from it.
  await page.getByRole("button", { name: "New character" }).click();
  const card = page.getByRole("dialog");
  await card.getByRole("textbox", { name: "Name", exact: true }).fill("Kael");
  await card.getByRole("textbox", { name: "The claim, in one line" }).fill("Kael is a ship's captain.");
  await card.getByRole("button", { name: "Lock into Story Bible" }).click();
  await expect(card.getByText("Kael is a ship's captain.")).toBeVisible();
  await card.getByRole("button", { name: "Close", exact: true }).click();
  await page.getByRole("button", { name: "Create series from this book" }).click();
  await expect(page.getByText("1 locked")).toBeVisible();

  // Back on the shelf, open the series workspace and start a second book in it.
  await page.getByRole("button", { name: "Go to all manuscripts" }).click();
  await page.getByRole("button", { name: "Open series →" }).click();
  await page.getByRole("button", { name: "Open series workspace →" }).click();
  await page.getByRole("button", { name: "Books", exact: true }).click();
  await page.getByRole("textbox", { name: "+ New book in this series" }).fill("Book Two");
  await page.getByRole("button", { name: "+ New book in this series" }).click();
  await expect(page.getByRole("textbox", { name: "Manuscript title" })).toHaveValue("Book Two");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click(); // the first-time Handbook

  // The new book has no facts of its own, but its Story Bible shows the series canon.
  await expect(page.getByText("0 locked · 1 from the series")).toBeVisible();
  const roster = page.locator(".bible-roster");
  await expect(roster.getByText("Kael")).toBeVisible();
  await expect(roster.getByText("From the series")).toBeVisible();

  // Opening it shows the claim, marked, with nothing that edits, hides or removes it, and no delete for the card.
  await roster.getByRole("button", { name: /Kael/ }).click();
  const overlay = page.getByRole("dialog");
  const claim = overlay.locator(".locked-fact.is-from-series");
  await expect(claim).toContainText("Kael is a ship's captain.");
  await expect(claim).toContainText("From the series");
  await expect(claim.getByRole("button")).toHaveCount(0);
  await expect(overlay.getByRole("button", { name: "Delete this card" })).toHaveCount(0);
  await expect(overlay.getByText("This card comes from the series canon")).toBeVisible();
});
