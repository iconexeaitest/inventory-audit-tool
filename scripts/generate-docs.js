import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Document, HeadingLevel, ImageRun, Packer, Paragraph, TextRun } from "docx";

const root = process.cwd();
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
  const data = await readFile(resolve(root, "public/help", name));
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  const displayWidth = 600;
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
    new Paragraph({ alignment: "center", children: [new TextRun({ text: caption, italics: true, size: 18 })] }),
  ];
}

async function saveDocument(name, children) {
  const document = new Document({
    creator: "Stocktake",
    title: name,
    description: "Stocktake user documentation and verification evidence",
    sections: [{
      properties: { page: { margin: { top: 720, right: 900, bottom: 720, left: 900 } } },
      children,
    }],
  });
  await writeFile(resolve(root, "docs", name), await Packer.toBuffer(document));
}

const guide = [
  new Paragraph({ text: "Stocktake | User guide", heading: HeadingLevel.TITLE }),
  paragraph(`Version 0.2 · ${today}`),
  paragraph("A local-first inventory audit preparation workbench. This guide explains the browser preview and Tauri desktop workflow; verify all source data and conclusions independently."),
  heading("1. Start a review"),
  bullet("Preserve the original client listing. Confirm its period, completeness, currency, and source before importing."),
  bullet("Use the sample data or download the CSV template. Import the listing and investigate each review flag against source evidence."),
  bullet("Record client explanations in the observation workflow and keep supporting correspondence in the engagement file."),
  bullet("Export the observations or findings for reviewer follow-up. These outputs are preparation aids, not audit opinions."),
  ...(await screenshot("dashboard.png", "Dashboard: portfolio metrics and high-priority review signals.")),
  heading("2. Import and normalize inventory"),
  paragraph("The browser and desktop app accept CSV, JSON arrays, and modern .xlsx workbooks. The desktop app also accepts labeled plain text. CSV and Excel headers are case-insensitive; SKU, description, quantity, and unit cost are required. Excel imports search worksheets in order for a matching header row within the first 30 rows. Legacy .xls files must be saved as .xlsx. NRV, opening quantity/value, COGS, age, physical count, category, location, and supplier are optional."),
  paragraph("Common aliases include item/material code for SKU, item/material description for description, qty on hand/closing stock qty for quantity, and average/standard cost for unit cost. Malformed or incomplete required data is rejected with worksheet and row context. Existing SKUs are updated on import; blank rows and preamble text before the header are ignored."),
  ...(await screenshot("inventory.png", "Inventory listing: search, review flags, and item-level details.")),
  ...(await screenshot("help-menu.png", "In-app help menu: select a topic from the left navigation.")),
  ...(await screenshot("excel-import.png", "Synthetic FMCG Excel workbook imported into the inventory listing.")),
  heading("3. Understand the screening metrics"),
  bullet("Closing value is reported quantity multiplied by reported unit cost."),
  bullet("Potential NRV write-down is an indicator comparing cost with supplied NRV; it is not a conclusion that a write-down is required."),
  bullet("Portfolio turnover is shown only when opening values and COGS are available. Days in inventory and count variances are screening signals."),
  bullet("Flags identify negative quantities, possible NRV shortfalls, aged stock, and physical-count variances. Review the underlying evidence and accounting policy."),
  paragraph("Stocktake displays values without a currency symbol and does not infer currency, tax treatment, cost formula, or accounting framework. Confirm that all amounts use one consistent source currency."),
  heading("4. Clarifications and preferences"),
  paragraph("Record client responses and auditor notes against the relevant SKU. A cleared status records a reviewer action; it does not suppress an underlying current flag. Display settings include light/dark appearance, background and accent color, zoom, and Normal/Compact/Free table density."),
  heading("5. AI, MCP, and reports"),
  paragraph("Only the desktop build enables configured model calls and native report dialogs. Agent runs are explicit and send inventory context to the selected provider. The workflow produces review drafts only and cannot modify inventory. API keys are stored in Windows Credential Manager in the intended Windows desktop build."),
  paragraph("The local stdio MCP server provides read-only summary and review-flag tools. Remote MCP is currently limited to an HTTPS connectivity check; remote tool execution is not integrated. XLSX and DOCX exports are available in the desktop report flow."),
  heading("6. Privacy and professional-use boundary"),
  paragraph("The browser preview stores inventory in browser storage. The desktop app stores its workspace locally. Do not send client data to a model endpoint unless permitted by engagement policy. AI output is not evidence or an audit conclusion. Validate results against source records and applicable accounting requirements."),
];

const report = [
  new Paragraph({ text: "Stocktake | Test and build report", heading: HeadingLevel.TITLE }),
  paragraph(`Version 0.2 · Evidence date: ${today}`),
  paragraph("This report records checks executed for this build and separates them from platform and integration work that remains unverified."),
  heading("1. Executed verification"),
  bullet("JavaScript unit tests: 6 passed using npm test, including preamble/header discovery and row-specific validation."),
  bullet("Browser end-to-end tests: 8 passed using Playwright 1.66.1, including CSV, organized/unorganized Excel, invalid workbook rejection, currency-neutral value display, help screenshots, and background preference persistence."),
  bullet("Production frontend build: npm run build completed; bundled Open Sans and Montserrat fonts and help screenshots."),
  bullet("Rust workspace tests, Docker health check, and Tauri native compile: results are recorded in docs/build-plan.html after verification."),
  ...(await screenshot("dashboard.png", "Captured dashboard used in the user guide and browser checks.")),
  ...(await screenshot("inventory.png", "Captured inventory view used in the user guide and browser checks.")),
  heading("2. Not verified on this host"),
  bullet("Windows x64 NSIS installer generation, clean-machine installation, launch, and Credential Manager behavior require a Windows runner."),
  bullet("Remote model-provider and MCP integration require explicitly configured test endpoints and credentials."),
  bullet("Legacy .xls, arbitrary PDF/DOCX intake, OCR, and remote MCP tool execution are not implemented."),
  heading("3. Interpretation"),
  paragraph("Passing unit and browser tests verifies only the tested cases. It does not establish accounting accuracy for client data, platform security, audit compliance, or Windows release readiness. Review the build tracker for current evidence and open release gates."),
];

await saveDocument("user-guide.docx", guide);
await saveDocument("test-report.docx", report);
console.log("Generated docs/user-guide.docx and docs/test-report.docx");
