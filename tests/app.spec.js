import { expect, test } from "@playwright/test";

test("dashboard and navigation expose the core audit workflow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Good morning, auditor" })).toBeVisible();
  await expect(page.getByText("Closing stock value")).toBeVisible();
  await page.getByRole("button", { name: "Inventory", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inventory listing" })).toBeVisible();
  await expect(page.getByText("EL-2048")).toBeVisible();
});

test("CSV import updates inventory and keeps review metrics available", async ({ page }) => {
  await page.goto("/");
  await page.locator("#fileInput").setInputFiles({
    name: "client-stock.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("sku,description,quantity,unit_cost,nrv_per_unit\nTEST-1,Test item,4,10,7\n"),
  });
  await expect(page.getByText(/Imported 1 item/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Inventory listing" })).toBeVisible();
  await expect(page.getByText("TEST-1")).toBeVisible();
  await expect(page.getByText("NRV below cost")).toBeVisible();
});

test("help guide contains workflow instructions and screenshot illustrations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Help & guide" }).click();
  await expect(page.getByRole("heading", { name: "Help & user guide" })).toBeVisible();
  await expect(page.locator('img[alt^="Stocktake overview"]')).toBeVisible();
});

test("display settings persist the selected background color", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Display settings" }).click();
  await page.locator("#settingsForm select[name='theme']").selectOption("dark");
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect.poll(() => page.locator("body").evaluate((body) => getComputedStyle(body).getPropertyValue("--canvas").trim())).toBe("#1a1a1a");
  await page.getByRole("button", { name: "Display settings" }).click();
  await page.locator("#setting-background").evaluate((input) => {
    input.value = "#fedcba";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.getByRole("button", { name: "Save preferences" }).click();
  await expect.poll(() => page.locator("body").evaluate((body) => getComputedStyle(body).getPropertyValue("--canvas").trim())).toBe("#fedcba");
  await page.reload();
  await expect.poll(() => page.locator("body").evaluate((body) => getComputedStyle(body).getPropertyValue("--canvas").trim())).toBe("#fedcba");
});
