import { expect, test } from "@playwright/test";
import { resolve } from "node:path";

test("dashboard and navigation expose the core audit workflow", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Good morning, auditor" })).toBeVisible();
  await expect(page.getByText("Closing stock value")).toBeVisible();
  await page.getByRole("button", { name: "Inventory", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Inventory listing" })).toBeVisible();
  await expect(page.getByText("EL-2048")).toBeVisible();
});

test("inventory values display without an assumed currency symbol", async ({ page }) => {
  await page.goto("/");
  const summaryValues = await page.locator(".kpi-value").allTextContents();
  expect(summaryValues.join("")).not.toContain("$");
  await page.getByRole("button", { name: "Inventory", exact: true }).click();
  await expect(page.locator("table")).not.toContainText("$");
  await page.getByText("EL-2048", { exact: true }).click();
  await expect(page.locator(".dialog")).not.toContainText("$");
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

test("organized FMCG Excel workbook imports all inventory lines", async ({ page }) => {
  await page.goto("/");
  await page.locator("#fileInput").setInputFiles(resolve("TESTING RESULTS/sample-data/organized-fmcg-inventory.xlsx"));
  await expect(page.locator("#toast")).toContainText("Imported 12 items from organized-fmcg-inventory.xlsx · Inventory");
  await expect(page.getByText("FG-SHAM-100", { exact: true })).toBeVisible();
  await expect(page.getByText("RM-SURF-010", { exact: true })).toBeVisible();
  await expect(page.getByText("WIP-DET-501", { exact: true })).toBeVisible();
});

test("messy multi-sheet Excel workbook discovers the inventory table", async ({ page }) => {
  await page.goto("/");
  await page.locator("#fileInput").setInputFiles(resolve("TESTING RESULTS/sample-data/unorganized-fmcg-inventory.xlsx"));
  await expect(page.locator("#toast")).toContainText("Imported 5 items from unorganized-fmcg-inventory.xlsx · Stock Ledger");
  await expect(page.getByText("RM-ALK-011", { exact: true })).toBeVisible();
  await expect(page.getByText("PK-LBL-302", { exact: true })).toBeVisible();
  await expect(page.getByText("Legacy Warehouse Export", { exact: true })).toHaveCount(0);
});

test("Excel workbook without required headers is rejected without changing inventory", async ({ page }) => {
  await page.goto("/");
  const initialItems = await page.locator("tbody tr").count();
  await page.locator("#fileInput").setInputFiles(resolve("TESTING RESULTS/sample-data/invalid-missing-required-column.xlsx"));
  await expect(page.locator("#toast")).toContainText("No worksheet contains required inventory columns");
  await expect(page.locator("tbody tr")).toHaveCount(initialItems);
});

test("help guide contains workflow instructions and screenshot illustrations", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Help & guide" }).click();
  await expect(page.getByRole("heading", { name: "Help & user guide" })).toBeVisible();
  await expect(page.locator('img[alt^="Stocktake overview"]')).toBeVisible();
  await page.getByRole("button", { name: "Excel workbooks" }).click();
  await expect(page.getByText("Stocktake checks worksheets in order")).toBeVisible();
  await expect(page.locator('img[alt="Synthetic FMCG inventory workbook imported into Stocktake"]')).toBeVisible();
});

test("display settings persist the selected background color", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Display settings" }).click();
  await expect(page.getByLabel("Any compatible AI-model endpoint")).toBeVisible();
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
