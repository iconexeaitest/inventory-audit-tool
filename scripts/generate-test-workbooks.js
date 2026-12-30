import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import writeXlsxFile from "write-excel-file/node";

const output = resolve("TESTING RESULTS", "sample-data");
await mkdir(output, { recursive: true });

const organized = [
  ["SKU", "Description", "Category", "Location", "Supplier", "Quantity", "Unit Cost", "NRV per Unit", "Opening Quantity", "Opening Inventory Value", "COGS", "Age Days", "Physical Quantity"],
  ["FG-SHAM-100", "Brightday Herbal Shampoo 400 mL", "Finished goods", "FG-01", "Luma Packaging", 860, 72.5, 85, 900, 65250, 32500, 45, 860],
  ["FG-SOAP-200", "FreshLeaf Bath Soap 125 g", "Finished goods", "FG-01", "AromaWorks", 1380, 18.2, 20, 1500, 27300, 19200, 35, 1400],
  ["FG-DET-300", "PureWash Liquid Detergent 1 L", "Finished goods", "FG-02", "BottleMakers", 450, 96.4, 90, 520, 50128, 38000, 220, 442],
  ["FG-PASTE-410", "MintBright Toothpaste 150 g", "Finished goods", "FG-02", "FreshPack Co", 720, 31.75, 35, 680, 21590, 25400, 88, 720],
  ["RM-SURF-010", "Anionic surfactant blend", "Raw materials", "RM-01", "ChemSource", 2450, 44.8, 52, 2100, 94080, 72000, 62, 2445],
  ["RM-FRAG-020", "Citrus fragrance concentrate", "Raw materials", "RM-01", "ScentLab", 185, 310, 295, 260, 80600, 45000, 191, 185],
  ["RM-OIL-030", "Vegetable soap base", "Raw materials", "RM-02", "Harvest Ingredients", 3200, 27.6, 32, 2950, 81420, 76500, 74, 3200],
  ["PK-BTL-101", "HDPE bottle 1 L", "Packaging", "PK-01", "Luma Packaging", 5100, 4.25, 5.2, 4700, 19975, 16200, 29, 5100],
  ["PK-CART-205", "Printed carton 12-pack", "Packaging", "PK-02", "FreshPack Co", 96, 12.5, 10, 130, 1625, 11800, 402, 92],
  ["WIP-DET-501", "Detergent batch WIP", "Work in progress", "WIP-01", "Internal production", 640, 58.75, 68, 590, 34662.5, 29800, 12, 640],
  ["FG-WIPE-650", "CareSoft baby wipes 80-count", "Finished goods", "FG-03", "SoftTouch Supply", 0, 42, 49, 300, 12600, 25200, 365, 0],
  ["RM-CAP-040", "Flip-top closure 28 mm", "Packaging", "PK-01", "CapWorks", -18, 1.35, 1.6, 1200, 1620, 1850, 14, 0],
];

const unorganized = [
  {
    sheet: "Cover",
    data: [
      ["GREENLEAF CONSUMER GOODS — STOCK EXTRACT"],
      ["Synthetic test data only; all amounts are unitless and no currency is represented."],
      ["Inventory details are on the Stock Ledger worksheet."],
    ],
  },
  {
    sheet: "Stock Ledger",
    data: [
      ["Legacy Warehouse Export", null, null, null, null, null, null, null, null, null, null, null],
      ["Extract date", "30 Dec 2026", null, "Prepared by", "Planning Team"],
      [null, null, null, null, null, null, null, null, null, null, null, null],
      ["Material Code", "Item Description", "Storage Area", "Closing Stock Qty", "Average Cost", "NRV per Unit", "Opening Qty", "Period COGS", "Days in Stock", "Counted Quantity", "Supplier", "Lot Note"],
      ["RM-ALK-011", "Alkaline base 25 kg", "RM-A", "1,250", 16.4, 19, 1100, 14300, 52, 1250, "ChemSource", "bulk"],
      ["RM-THK-012", "Plant-derived thickener", "RM-A", 84, 225.5, 218, 95, 12000, 208, 80, "Harvest Ingredients", "review age"],
      [null, null, null, null, null, null, null, null, null, null, null, null],
      ["FG-SAN-220", "Hand sanitizer 250 mL", "FG-B", 305, 39.9, 44, 420, 16758, 176, 305, "BottleMakers", "finished"],
      ["PK-LBL-302", "Waterproof bottle labels", "PK-B", 7400, 0.82, 0.95, 6800, 4100, 21, 7350, "PrintHouse", "count variance"],
      ["WIP-SOAP-601", "Soap base curing batch", "WIP-C", 510, 24.75, 28, 480, 9200, 33, 510, "Internal production", "WIP"],
    ],
  },
];

const invalid = [
  {
    sheet: "Incomplete",
    data: [
      ["Material Code", "Item Description", "Closing Stock Qty"],
      ["FG-FAIL-001", "Missing unit cost example", 25],
    ],
  },
];

await writeXlsxFile([{ sheet: "Inventory", data: organized }]).toFile(resolve(output, "organized-fmcg-inventory.xlsx"));
await writeXlsxFile(unorganized).toFile(resolve(output, "unorganized-fmcg-inventory.xlsx"));
await writeXlsxFile(invalid).toFile(resolve(output, "invalid-missing-required-column.xlsx"));
console.log(`Generated ${resolve(output, "organized-fmcg-inventory.xlsx")}`);
console.log(`Generated ${resolve(output, "unorganized-fmcg-inventory.xlsx")}`);
console.log(`Generated ${resolve(output, "invalid-missing-required-column.xlsx")}`);
