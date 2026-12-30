import { chromium } from "@playwright/test";
import { preview } from "vite";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const outputDirectory = resolve("public/help");
const server = await preview({ preview: { host: "127.0.0.1", port: 4173, strictPort: true } });
let browser;

try {
  await mkdir(outputDirectory, { recursive: true });
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
  await page.goto("http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await page.screenshot({ path: resolve(outputDirectory, "dashboard.png"), fullPage: true });
  await page.getByRole("button", { name: "Inventory", exact: true }).click();
  await page.screenshot({ path: resolve(outputDirectory, "inventory.png"), fullPage: true });
} finally {
  if (browser) await browser.close();
  await new Promise((resolvePromise, reject) => {
    server.httpServer.close((error) => error ? reject(error) : resolvePromise());
  });
}
