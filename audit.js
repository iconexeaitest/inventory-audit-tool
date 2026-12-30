(function (root) {
  "use strict";

  const aliases = {
    sku: ["sku", "item code", "product code", "product sku", "stock code", "item number", "material code", "material number", "item id"],
    description: ["description", "item", "product", "name", "item description", "product description", "material description"],
    quantity: ["quantity", "qty", "qty on hand", "closing quantity", "closing stock qty", "closing stock quantity", "stock quantity", "stock on hand", "ending quantity"],
    unitCost: ["unit cost", "unit_cost", "cost per unit", "average cost", "avg cost", "average unit cost", "standard cost", "unit price", "cost per item"],
    nrvPerUnit: ["nrv", "nrv per unit", "nrv/unit", "net realizable value", "net realizable value per unit", "selling price"],
    openingQuantity: ["opening quantity", "opening_quantity", "opening qty", "opening stock", "opening stock qty"],
    openingValue: ["opening inventory value", "opening value", "opening stock value"],
    cogs: ["cogs", "cost of goods sold"],
    ageDays: ["age days", "age_days", "days in stock", "inventory age"],
    physicalQuantity: ["physical quantity", "physical_quantity", "physical count", "counted quantity", "count quantity"],
    category: ["category", "class", "product category", "material type", "stock class"],
    location: ["location", "warehouse", "site", "storage area", "warehouse location"],
    supplier: ["supplier", "vendor"],
  };

  function numberOrNull(value) {
    if (value === undefined || value === null || String(value).trim() === "") return null;
    const parsed = Number(String(value).replace(/,/g, "").trim());
    if (!Number.isFinite(parsed)) return null;
    return parsed;
  }

  function normalizeItem(row) {
    return {
      sku: String(row.sku || "").trim(),
      description: String(row.description || "").trim(),
      category: String(row.category || "Uncategorized").trim() || "Uncategorized",
      location: String(row.location || "").trim(),
      supplier: String(row.supplier || "").trim(),
      quantity: numberOrNull(row.quantity),
      unitCost: numberOrNull(row.unitCost),
      nrvPerUnit: numberOrNull(row.nrvPerUnit),
      openingQuantity: numberOrNull(row.openingQuantity),
      openingValue: numberOrNull(row.openingValue),
      cogs: numberOrNull(row.cogs),
      ageDays: numberOrNull(row.ageDays),
      physicalQuantity: numberOrNull(row.physicalQuantity),
    };
  }

  function normalizeHeader(value) {
    return String(value ?? "").toLowerCase().replace(/[_\s]+/g, " ").trim();
  }

  const canonicalHeaders = new Map();
  Object.entries(aliases).forEach(([field, names]) => {
    names.forEach((name) => canonicalHeaders.set(normalizeHeader(name), field));
  });
  const requiredFields = ["sku", "description", "quantity", "unitCost"];

  function findHeaderRow(rows) {
    const scanLength = Math.min(rows.length, 30);
    for (let rowIndex = 0; rowIndex < scanLength; rowIndex += 1) {
      const indexes = new Map();
      (rows[rowIndex] || []).forEach((header, columnIndex) => {
        const field = canonicalHeaders.get(normalizeHeader(header));
        if (field && !indexes.has(field)) indexes.set(field, columnIndex);
      });
      if (requiredFields.every((field) => indexes.has(field))) return { rowIndex, indexes };
    }
    return null;
  }

  function hasRequiredHeaders(rows) {
    return Array.isArray(rows) && findHeaderRow(rows) !== null;
  }

  function parseRows(rows, source = "Inventory") {
    if (!Array.isArray(rows)) throw new Error(`${source}: the worksheet data is invalid.`);
    const header = findHeaderRow(rows);
    if (!header) {
      throw new Error(`${source}: required columns (SKU, description, quantity, and unit cost) were not found in the first 30 rows.`);
    }
    const items = [];
    rows.forEach((cells, rowIndex) => {
      if (rowIndex <= header.rowIndex) return;
      const raw = {};
      let hasMappedData = false;
      header.indexes.forEach((columnIndex, field) => {
        const value = cells?.[columnIndex] ?? "";
        raw[field] = value;
        if (String(value).trim() !== "") hasMappedData = true;
      });
      if (!hasMappedData) return;

      const item = normalizeItem(raw);
      const rowNumber = rowIndex + 1;
      if (!item.sku || !item.description) {
        throw new Error(`${source}, row ${rowNumber}: SKU and description are required.`);
      }
      if (item.quantity === null || item.unitCost === null) {
        throw new Error(`${source}, row ${rowNumber}: quantity and unit cost must be valid numbers.`);
      }
      items.push(item);
    });
    if (items.length === 0) {
      throw new Error(`${source}: header found on row ${header.rowIndex + 1}, but no inventory rows were found.`);
    }
    return items;
  }

  function parseCSV(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const input = String(text).replace(/^\uFEFF/, "");

    for (let i = 0; i < input.length; i += 1) {
      const char = input[i];
      if (quoted && char === '"' && input[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (char === '"') {
        quoted = !quoted;
      } else if (!quoted && char === ",") {
        row.push(cell);
        cell = "";
      } else if (!quoted && (char === "\n" || char === "\r")) {
        if (char === "\r" && input[i + 1] === "\n") i += 1;
        row.push(cell);
        if (row.some((value) => value.trim() !== "")) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += char;
      }
    }
    if (quoted) throw new Error("The CSV contains an unclosed quoted field.");
    row.push(cell);
    if (row.some((value) => value.trim() !== "")) rows.push(row);
    return parseRows(rows, "CSV");
  }

  function analyzeItem(item) {
    const quantity = item.quantity ?? 0;
    const unitCost = item.unitCost ?? 0;
    const value = quantity * unitCost;
    const nrvValue = item.nrvPerUnit === null ? null : quantity * item.nrvPerUnit;
    const writeDown = nrvValue === null ? null : Math.max(0, value - nrvValue);
    const openingValue = item.openingValue ??
      (item.openingQuantity === null ? null : item.openingQuantity * unitCost);
    const averageInventory = openingValue === null ? null : (openingValue + value) / 2;
    const turnover = item.cogs === null || !averageInventory || averageInventory <= 0
      ? null
      : item.cogs / averageInventory;
    const variance = item.physicalQuantity === null ? null : item.physicalQuantity - quantity;
    const flags = [];
    if (quantity < 0) flags.push({ type: "negative-stock", label: "Negative stock", severity: "high" });
    if (unitCost < 0) flags.push({ type: "negative-cost", label: "Negative unit cost", severity: "high" });
    if (writeDown > 0.005) flags.push({ type: "nrv-shortfall", label: "NRV below cost", severity: "high" });
    if (item.ageDays !== null && item.ageDays >= 180) {
      flags.push({ type: "aged-stock", label: "Aged stock", severity: item.ageDays >= 365 ? "high" : "medium" });
    }
    if (variance !== null && Math.abs(variance) > 0.000001) {
      flags.push({ type: "count-variance", label: "Count variance", severity: "medium" });
    }
    return { value, nrvValue, writeDown, openingValue, turnover, daysInInventory: turnover ? 365 / turnover : null, variance, flags };
  }

  function analyzePortfolio(items) {
    const lines = items.map((item) => ({ item, metrics: analyzeItem(item) }));
    const closingValue = lines.reduce((sum, line) => sum + line.metrics.value, 0);
    const potentialWriteDown = lines.reduce((sum, line) => sum + (line.metrics.writeDown || 0), 0);
    const hasCompleteOpeningData = lines.length > 0 && lines.every((line) =>
      line.metrics.openingValue !== null && line.item.cogs !== null);
    const openingValue = hasCompleteOpeningData
      ? lines.reduce((sum, line) => sum + line.metrics.openingValue, 0)
      : null;
    const totalCogs = lines.reduce((sum, line) => sum + (line.item.cogs || 0), 0);
    const averageInventory = hasCompleteOpeningData
      ? (openingValue + closingValue) / 2
      : null;
    return {
      lines,
      closingValue,
      potentialWriteDown,
      flaggedCount: lines.filter((line) => line.metrics.flags.length).length,
      totalItems: items.length,
      turnover: averageInventory > 0 && totalCogs > 0 ? totalCogs / averageInventory : null,
    };
  }

  root.AuditCore = { analyzeItem, analyzePortfolio, hasRequiredHeaders, normalizeItem, parseCSV, parseRows };
  if (typeof module !== "undefined" && module.exports) module.exports = root.AuditCore;
})(typeof globalThis !== "undefined" ? globalThis : this);
