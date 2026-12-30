# Stocktake

Stocktake is an inventory audit workbench for preparing a first-pass, item-level
review from a client stock listing. It is a dependency-free browser prototype:
your inventory and clarifications are saved in this browser, not uploaded.

## Run it

Open [`index.html`](./index.html) in a current desktop browser. No build step or
network connection is required. The app starts with illustrative sample data;
use **Import CSV** to bring in a client listing or **Download template** to see
the accepted columns. Imported items with an existing SKU update that item.

The CSV import accepts these fields (column names are case-insensitive):

| Field | Required | Examples / accepted aliases |
| --- | --- | --- |
| `sku` | Yes | `item code`, `product code`, `stock code` |
| `description` | Yes | `item`, `product`, `name` |
| `quantity` | Yes | `qty on hand`, `closing quantity`, `stock quantity` |
| `unit_cost` | Yes | `cost per unit`, `average cost`, `unit price` |
| `nrv_per_unit` | No | `nrv`, `net realizable value`, `selling price` |
| `opening_quantity` | No | `opening qty`, `opening stock` |
| `cogs` | No | `cost of goods sold` |
| `age_days` | No | `days in stock`, `inventory age` |
| `physical_quantity` | No | `counted quantity`, `count quantity` |
| `category`, `location`, `supplier` | No | Optional descriptive fields |

Quantities and monetary amounts should be numeric and in one consistent
currency. The app does not infer currency, tax treatment, cost formula, or
accounting policy. Review the source listing and client explanations before
relying on any result.

## Included in this prototype

- Item listing, search, category filtering, editable item details, and local
  browser persistence.
- Stock valuation, NRV comparison, potential write-down, inventory turnover
  (when opening inventory and COGS are provided), and days-in-inventory
  indicators.
- Review flags for negative quantity, potential NRV shortfall, old stock, and
  physical-count variance, with a client clarification log.
- CSV exports for the inventory and clarification/observation listing, plus a
  CSV import template.
- Responsive dashboard, zoom and density choices, appearance options, a help
  screen, and keyboard shortcuts (`/` search, `Ctrl/Cmd+O` import,
  `Ctrl/Cmd+E` export, `?` help).

This is an audit preparation aid, not an accounting system or an automated
compliance opinion. It does not determine Ind AS 2 / AS 2 compliance, select a
cost formula, authenticate source data, or replace auditor judgment and
evidence. Exceptions must be investigated and concluded by the engagement
team.

## Build status and roadmap

The live requirements, acceptance checks, and delivery status are maintained in
[`docs/build-plan.html`](./docs/build-plan.html). Native Tauri/Rust packaging,
Windows x64 installer generation, Docker deployment, MCP server tools, BYO-key
AI agents, automated tests, and DOCX/XLSX report generation are **not included
yet**. The prototype does not request or store an AI API key.

## License

MIT. See [`LICENSE`](./LICENSE).
