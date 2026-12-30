import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { createServer } from "vite";

const root = process.cwd();
const helpDirectory = resolve(root, "public/help");
const evidenceDirectory = resolve(root, "TESTING RESULTS/screenshots");
const server = await createServer({
  server: { host: "127.0.0.1", port: 4173, strictPort: true },
});
let browser;

try {
  await mkdir(helpDirectory, { recursive: true });
  await mkdir(evidenceDirectory, { recursive: true });
  await server.listen();
  browser = await chromium.launch({ headless: true });

  const helpContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  const helpPage = await helpContext.newPage();
  await helpPage.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await helpPage.screenshot({ path: resolve(helpDirectory, "dashboard.png"), fullPage: true });
  await helpPage.getByRole("button", { name: "Inventory", exact: true }).click();
  await helpPage.screenshot({ path: resolve(helpDirectory, "inventory.png"), fullPage: true });
  await helpPage.getByRole("button", { name: "Help & guide" }).click();
  await helpPage.evaluate(() => document.querySelector(".help-menu-reference")?.remove());
  await helpPage.screenshot({ path: resolve(helpDirectory, "help-menu.png"), fullPage: true });

  const scenarios = [
    {
      file: "organized-fmcg-inventory.xlsx",
      expected: "Imported 12 items",
      screenshot: "organized-xlsx-import.png",
      helpScreenshot: "excel-import.png",
    },
    {
      file: "unorganized-fmcg-inventory.xlsx",
      expected: "Imported 5 items",
      screenshot: "unorganized-xlsx-import.png",
    },
    {
      file: "invalid-missing-required-column.xlsx",
      expected: "No worksheet contains required inventory columns",
      screenshot: "invalid-workbook-validation.png",
    },
  ];

  for (const scenario of scenarios) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
    const page = await context.newPage();
    await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
    await page.locator("#fileInput").setInputFiles(resolve(root, "TESTING RESULTS/sample-data", scenario.file));
    const toast = page.locator("#toast");
    await toast.waitFor({ state: "visible" });
    const message = (await toast.textContent())?.trim() || "";
    assert.ok(message.includes(scenario.expected), `${scenario.file}: ${message}`);
    if (scenario.helpScreenshot) {
      await page.screenshot({ path: resolve(helpDirectory, scenario.helpScreenshot), fullPage: true });
    }
    await page.screenshot({ path: resolve(evidenceDirectory, scenario.screenshot), fullPage: true });
    await context.close();
  }

  await helpPage.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await helpPage.getByRole("button", { name: "Help & guide" }).click();
  const menuImage = helpPage.locator('img[alt="Help menu with the Getting started topic selected"]');
  await menuImage.evaluate((image) => image.decode());
  await helpPage.getByRole("button", { name: "Excel workbooks" }).click();
  const workbookImage = helpPage.locator('img[alt="Synthetic FMCG inventory workbook imported into Stocktake"]');
  await workbookImage.evaluate((image) => image.decode());
  await helpPage.screenshot({ path: resolve(evidenceDirectory, "help-excel-menu.png"), fullPage: true });

  console.log("Captured dashboard, inventory, help-menu, Excel walkthrough, and workbook test screenshots.");
} finally {
  if (browser) await browser.close();
  await server.close();
}
