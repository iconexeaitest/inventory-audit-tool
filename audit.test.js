import assert from "node:assert/strict";
import { test } from "node:test";
import "./audit.js";

const AuditCore = globalThis.AuditCore;

test("CSV intake accepts aliases and quoted commas", () => {
  const [item] = AuditCore.parseCSV(
    'item code,description,qty on hand,cost per unit,nrv\nA-1,"Widget, large",2,10,8\n',
  );
  assert.equal(item.sku, "A-1");
  assert.equal(item.description, "Widget, large");
  assert.equal(item.quantity, 2);
  assert.equal(item.unitCost, 10);
});

test("CSV intake rejects malformed quotes and missing required headers", () => {
  assert.throws(() => AuditCore.parseCSV('sku,description,quantity,unit_cost\nA-1,"broken,2,3'));
  assert.throws(() => AuditCore.parseCSV("sku,description,quantity\nA-1,Widget,2"), /unit cost/);
});

test("item analysis reports value, NRV shortfall, and count variance", () => {
  const metrics = AuditCore.analyzeItem({
    quantity: 10,
    unitCost: 12,
    nrvPerUnit: 9,
    openingQuantity: null,
    openingValue: null,
    cogs: null,
    ageDays: 200,
    physicalQuantity: 9,
  });
  assert.equal(metrics.value, 120);
  assert.equal(metrics.writeDown, 30);
  assert.deepEqual(metrics.flags.map((flag) => flag.type), [
    "nrv-shortfall",
    "aged-stock",
    "count-variance",
  ]);
});

test("portfolio turnover requires complete opening values and COGS", () => {
  const item = {
    sku: "A-1",
    description: "Widget",
    category: "Tools",
    quantity: 10,
    unitCost: 12,
    nrvPerUnit: null,
    openingQuantity: 8,
    openingValue: null,
    cogs: 60,
    ageDays: null,
    physicalQuantity: null,
  };
  const portfolio = AuditCore.analyzePortfolio([item]);
  assert.equal(portfolio.turnover, 60 / 108);
  assert.equal(AuditCore.analyzePortfolio([{ ...item, cogs: null }]).turnover, null);
});
