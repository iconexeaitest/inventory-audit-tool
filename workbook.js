import readExcelFile from "read-excel-file/browser";

export async function parseWorkbook(input) {
  const sheets = await readExcelFile(input);
  const core = globalThis.AuditCore;
  if (!Array.isArray(sheets) || !core) {
    throw new Error("The workbook could not be read by the inventory parser.");
  }
  for (const { sheet, data } of sheets) {
    if (core.hasRequiredHeaders(data)) {
      return {
        items: core.parseRows(data, `Worksheet "${sheet}"`),
        sheetName: sheet,
      };
    }
  }
  const sheetNames = sheets.map(({ sheet }) => sheet).filter(Boolean);
  const checked = sheetNames.length ? ` Checked: ${sheetNames.join(", ")}.` : "";
  throw new Error(`No worksheet contains required inventory columns (SKU, description, quantity, and unit cost) within its first 30 rows.${checked}`);
}
