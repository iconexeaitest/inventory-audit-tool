import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import {
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  TextRun,
} from "docx";

const root = process.cwd();
const outputDirectory = resolve(root, "TESTING RESULTS");
const screenshotsDirectory = resolve(outputDirectory, "screenshots");
const today = new Date().toISOString().slice(0, 10);

function heading(text, level = HeadingLevel.HEADING_1) {
  return new Paragraph({ text, heading: level, keepNext: true });
}

function paragraph(text) {
  return new Paragraph({ children: [new TextRun(text)], spacing: { after: 120 } });
}

function bullet(text) {
  return new Paragraph({ text, bullet: { indent: 360 }, spacing: { after: 80 } });
}

async function screenshot(name, caption) {
  const data = await readFile(resolve(screenshotsDirectory, name));
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  const displayWidth = 560;
  return [
    new Paragraph({
      alignment: "center",
      children: [
        new ImageRun({
          type: "png",
          data,
          transformation: { width: displayWidth, height: Math.round(displayWidth * height / width) },
        }),
      ],
    }),
    new Paragraph({
      alignment: "center",
      children: [new TextRun({ text: caption, italics: true, size: 18 })],
      spacing: { after: 180 },
    }),
  ];
}

await mkdir(outputDirectory, { recursive: true });

const report = [
  new Paragraph({ text: "TESTING RESULTS", heading: HeadingLevel.TITLE }),
  paragraph(`Synthetic FMCG inventory workbook parsing · Evidence date: ${today}`),
  paragraph("All workbook contents are synthetic and use no real company, supplier, or client data. Values are shown without a currency symbol and no currency is represented."),
  heading("1. Summary"),
  paragraph("Excel (.xlsx) imports were tested through the Stocktake browser app using organized and unorganized manufacturing/FMCG inventory workbooks. Initial testing found that the browser treated workbook bytes as text and rejected .xlsx files. The importer was updated to read workbook sheets, discover the first matching inventory header, normalize common header aliases, and report invalid workbooks without changing inventory."),
  heading("2. Test cases"),
  bullet("Initial defect — FAIL before fix: organized-fmcg-inventory.xlsx was rejected with “The browser preview supports CSV and JSON.” This screenshot records the original behavior."),
  bullet("Organized workbook — PASS after fix: 12 finished-goods, raw-material, packaging, and work-in-progress rows imported from the Inventory sheet."),
  bullet("Unorganized workbook — PASS after fix: 5 rows imported from Stock Ledger after a cover sheet, title/report notes, blank rows, and aliased headers."),
  bullet("Invalid workbook — PASS: a sheet missing the required unit-cost column is rejected with a worksheet-specific message; existing inventory remains unchanged."),
  bullet("In-app help — PASS: the Excel workbooks topic explains supported files, header discovery, limitations, and shows a screenshot of imported synthetic inventory."),
  heading("3. Screenshots"),
  ...(await screenshot("initial-xlsx-import-error.png", "Initial failure before correction: the browser preview rejected the .xlsx workbook.")),
  ...(await screenshot("organized-xlsx-import.png", "Retest: all 12 organized FMCG inventory rows imported.")),
  ...(await screenshot("unorganized-xlsx-import.png", "Retest: header discovery skipped the cover sheet and report preamble.")),
  ...(await screenshot("invalid-workbook-validation.png", "Expected validation: missing required headers are rejected without importing rows.")),
  ...(await screenshot("help-excel-menu.png", "In-app Help & user guide menu with the Excel workbooks topic selected.")),
  heading("4. Implementation and scope"),
  bullet("Excel reader supports modern .xlsx workbooks, multiple worksheets, the first valid worksheet, headers within the first 30 rows, case-insensitive aliases, and blank rows."),
  bullet("Legacy .xls workbooks, scanned documents/OCR, arbitrary PDF/DOCX extraction, and fully unstructured spreadsheet layouts are not supported."),
  bullet("Invalid required columns or item values fail explicitly. Non-empty malformed rows are not silently discarded."),
  bullet("The desktop UI uses the same workbook reader and sends normalized JSON through the existing Rust validation command; a native Windows/Tauri UI run was not performed for this report."),
  heading("5. Automated verification"),
  bullet("JavaScript unit tests: 6 passed with npm test."),
  bullet("Browser end-to-end tests: 8 passed with npm run test:e2e, including organized, unorganized, and invalid workbook scenarios."),
  bullet("Production frontend build completed with npm run build."),
  paragraph("Passing tests cover the synthetic cases only. Confirm real workbook completeness, source currency, accounting context, and every audit conclusion against source evidence."),
];

const document = new Document({
  creator: "Stocktake",
  title: "TESTING RESULTS — Synthetic FMCG workbook parsing",
  description: "Synthetic workbook import test cases, screenshots, and verification results",
  sections: [{
    properties: { page: { margin: { top: 720, right: 900, bottom: 720, left: 900 } } },
    children: report,
  }],
});

const path = resolve(outputDirectory, "TESTING RESULTS.docx");
await writeFile(path, await Packer.toBuffer(document));
console.log(`Generated ${path}`);
