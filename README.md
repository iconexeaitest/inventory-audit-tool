# Stocktake

Stocktake is a local-first inventory audit workbench. It combines a browser
preview with a Rust/Tauri desktop foundation for local persistence, inventory
normalization, guarded AI review, and Office report exports. AI output is draft
assistance only; it cannot edit the inventory or issue an audit opinion.

## Run the browser preview

Requires Node.js 22 or newer.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite (normally `http://127.0.0.1:5173`). The
browser preview stores data in browser storage and does not enable native
credential storage, agent calls, or desktop report dialogs.

## Build and run the desktop app

Install Rust stable, Node.js 22, and the prerequisites for
[Tauri 2](https://tauri.app/start/prerequisites/). On Linux, the CI workflow
installs GTK/WebKit and related development packages.

```sh
npm ci
cargo test --workspace
npm run tauri -- dev
```

Build the configured Windows x64 NSIS installer on Windows:

```powershell
npm ci
npm run tauri -- build --target x86_64-pc-windows-msvc --bundles nsis
```

The GitHub Actions workflow uploads the resulting installer as
`stocktake-windows-x64-installer`. Windows packaging and launch still require
validation on a Windows runner.

## Inventory input and analysis

The browser and desktop app accept CSV, JSON arrays, and modern `.xlsx`
workbooks; the desktop app also accepts labeled plain text. Spreadsheet headers
are matched case-insensitively, and Excel imports search worksheets for a
required-header row within the first 30 rows. CSV field names are
case-insensitive:

| Field | Required | Examples / accepted aliases |
| --- | --- | --- |
| `sku` | Yes | `item code`, `product code`, `stock code`, `material code` |
| `description` | Yes | `item`, `product`, `name`, `material description` |
| `quantity` | Yes | `qty on hand`, `closing quantity`, `closing stock qty` |
| `unit_cost` | Yes | `cost per unit`, `average cost`, `standard cost` |
| `nrv_per_unit` | No | `nrv`, `net realizable value`, `selling price` |
| `opening_quantity` | No | `opening qty`, `opening stock` |
| `cogs` | No | `cost of goods sold` |
| `age_days` | No | `days in stock`, `inventory age` |
| `physical_quantity` | No | `counted quantity`, `count quantity` |
| `category`, `location`, `supplier` | No | Optional descriptive fields |

The analysis includes valuation, NRV shortfall indicators, turnover where
opening inventory and COGS are supplied, age, and count variances. Quantities
and amounts must use one consistent currency. Currency, tax treatment, cost
formula, and accounting policy are not inferred. Values display without a currency symbol; confirm the source
currency independently. Legacy `.xls`, PDF/DOCX source intake, OCR, and
arbitrary-layout extraction are not implemented.

Synthetic organized and multi-sheet FMCG workbooks, captured test evidence,
and a DOCX report are kept in [`TESTING RESULTS`](<./TESTING RESULTS/>).
Regenerate the workbooks with `npm run fixtures:generate`, browser evidence
with `npm run capture:help`, and the report with `npm run test-results:generate`.

## Agents, MCP, and reports

- In the desktop app, users can configure an OpenAI-compatible endpoint and
  explicitly run a bounded review/report draft workflow. Credentials are
  intended for Windows Credential Manager; agent runs send inventory context to
  the configured provider. Review every output.
- The standalone `stocktake-mcp` stdio server exposes read-only inventory
  summary and review-flag tools:

  ```sh
  cargo run --manifest-path src-tauri/Cargo.toml --bin stocktake-mcp
  ```

- XLSX summary/detail and DOCX finding exports are available through the desktop
  report flow.
- Remote MCP support currently tests an HTTPS endpoint; remote tool
  discovery/execution is not integrated into the agent workflow.

## Docker preview

```sh
docker compose -f docker/docker-compose.yml up --build
```

The Docker service is a static web preview. It does not run the Tauri shell,
Rust agents, MCP server, or native report dialogs.

## Tests and status

```sh
npm test
npm run build
npm run test:e2e
cargo test --workspace
```

See [`docs/build-plan.html`](./docs/build-plan.html) for requirements, current
acceptance evidence, and release gaps. The Linux build does not verify a
Windows installer or platform-specific credential storage.

Stocktake is an audit preparation aid, not an accounting system or automated
compliance opinion. It does not determine Ind AS 2 / AS 2 compliance, select a
cost formula, authenticate source data, or replace auditor judgment and
evidence. Exceptions require investigation and conclusion by the engagement
team.

## License

The application is MIT licensed. Bundled Open Sans and Montserrat fonts are
under the SIL Open Font License; see [`licenses/`](./licenses/).
