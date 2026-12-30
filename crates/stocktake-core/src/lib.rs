use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum CoreError {
    #[error("Invalid CSV: {0}")]
    Csv(#[from] csv::Error),
    #[error("Invalid data: {0}")]
    InvalidData(String),
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InventoryItem {
    pub sku: String,
    pub description: String,
    #[serde(default = "default_category")]
    pub category: String,
    #[serde(default)]
    pub location: String,
    #[serde(default)]
    pub supplier: String,
    pub quantity: Option<f64>,
    #[serde(alias = "unit_cost")]
    pub unit_cost: Option<f64>,
    #[serde(default, alias = "nrv_per_unit")]
    pub nrv_per_unit: Option<f64>,
    #[serde(default, alias = "opening_quantity")]
    pub opening_quantity: Option<f64>,
    #[serde(default, alias = "opening_inventory_value", alias = "opening_value")]
    pub opening_value: Option<f64>,
    #[serde(default)]
    pub cogs: Option<f64>,
    #[serde(default, alias = "age_days")]
    pub age_days: Option<f64>,
    #[serde(default, alias = "physical_quantity")]
    pub physical_quantity: Option<f64>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Clarification {
    pub note: String,
    pub status: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DisplaySettings {
    pub theme: String,
    pub accent: String,
    pub zoom: u16,
    pub density: String,
}

impl Default for DisplaySettings {
    fn default() -> Self {
        Self {
            theme: "light".into(),
            accent: "#315b4b".into(),
            zoom: 100,
            density: "normal".into(),
        }
    }
}

#[derive(Clone, Debug, Default, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Workspace {
    #[serde(default)]
    pub items: Vec<InventoryItem>,
    #[serde(default)]
    pub clarifications: BTreeMap<String, Clarification>,
    #[serde(default)]
    pub settings: DisplaySettings,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReviewFlag {
    pub kind: String,
    pub label: String,
    pub severity: String,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ItemMetrics {
    pub value: f64,
    pub nrv_value: Option<f64>,
    pub write_down: Option<f64>,
    pub opening_value: Option<f64>,
    pub turnover: Option<f64>,
    pub days_in_inventory: Option<f64>,
    pub variance: Option<f64>,
    pub flags: Vec<ReviewFlag>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PortfolioMetrics {
    pub lines: Vec<AnalyzedLine>,
    pub closing_value: f64,
    pub potential_write_down: f64,
    pub flagged_count: usize,
    pub total_items: usize,
    pub turnover: Option<f64>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzedLine {
    pub item: InventoryItem,
    pub metrics: ItemMetrics,
}

fn default_category() -> String {
    "Uncategorized".into()
}

fn canonical_header(header: &str) -> String {
    header
        .trim()
        .to_ascii_lowercase()
        .replace(['_', '-'], " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn field_for_header(header: &str) -> Option<&'static str> {
    match canonical_header(header).as_str() {
        "sku" | "item code" | "product code" | "stock code" | "item number" => Some("sku"),
        "description" | "item" | "product" | "name" | "item description" => Some("description"),
        "category" | "class" | "product category" => Some("category"),
        "location" | "warehouse" | "site" => Some("location"),
        "supplier" | "vendor" => Some("supplier"),
        "quantity" | "qty" | "qty on hand" | "closing quantity" | "stock quantity" => {
            Some("quantity")
        }
        "unit cost" | "cost per unit" | "average cost" | "unit price" => Some("unit_cost"),
        "nrv" | "nrv per unit" | "net realizable value" | "selling price" => {
            Some("nrv_per_unit")
        }
        "opening quantity" | "opening qty" | "opening stock" => Some("opening_quantity"),
        "opening inventory value" | "opening value" | "opening stock value" => {
            Some("opening_value")
        }
        "cogs" | "cost of goods sold" => Some("cogs"),
        "age days" | "days in stock" | "inventory age" => Some("age_days"),
        "physical quantity" | "counted quantity" | "count quantity" => Some("physical_quantity"),
        _ => None,
    }
}

fn parse_number(value: &str, field: &str, row: usize) -> Result<Option<f64>, CoreError> {
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return Ok(None);
    }
    let normalized = trimmed.replace(',', "");
    let number = normalized.parse::<f64>().map_err(|_| {
        CoreError::InvalidData(format!("Row {row}: {field} must be a valid number."))
    })?;
    if !number.is_finite() {
        return Err(CoreError::InvalidData(format!(
            "Row {row}: {field} must be finite."
        )));
    }
    Ok(Some(number))
}

fn item_from_values(
    values: &BTreeMap<&str, String>,
    row: usize,
) -> Result<InventoryItem, CoreError> {
    let value = |field: &str| values.get(field).map(String::as_str).unwrap_or("");
    let sku = value("sku").trim().to_string();
    let description = value("description").trim().to_string();
    if sku.is_empty() || description.is_empty() {
        return Err(CoreError::InvalidData(format!(
            "Row {row}: SKU and description are required."
        )));
    }
    let quantity = parse_number(value("quantity"), "quantity", row)?.ok_or_else(|| {
        CoreError::InvalidData(format!("Row {row}: quantity is required."))
    })?;
    let unit_cost = parse_number(value("unit_cost"), "unit cost", row)?.ok_or_else(|| {
        CoreError::InvalidData(format!("Row {row}: unit cost is required."))
    })?;
    Ok(InventoryItem {
        sku,
        description,
        category: non_empty_or(value("category"), "Uncategorized"),
        location: value("location").trim().to_string(),
        supplier: value("supplier").trim().to_string(),
        quantity: Some(quantity),
        unit_cost: Some(unit_cost),
        nrv_per_unit: parse_number(value("nrv_per_unit"), "NRV per unit", row)?,
        opening_quantity: parse_number(value("opening_quantity"), "opening quantity", row)?,
        opening_value: parse_number(value("opening_value"), "opening value", row)?,
        cogs: parse_number(value("cogs"), "COGS", row)?,
        age_days: parse_number(value("age_days"), "age in days", row)?,
        physical_quantity: parse_number(value("physical_quantity"), "physical quantity", row)?,
    })
}

fn non_empty_or(value: &str, fallback: &str) -> String {
    let value = value.trim();
    if value.is_empty() {
        fallback.to_string()
    } else {
        value.to_string()
    }
}

pub fn parse_inventory_csv(text: &str) -> Result<Vec<InventoryItem>, CoreError> {
    let input = text.strip_prefix('\u{feff}').unwrap_or(text);
    let mut reader = csv::ReaderBuilder::new()
        .flexible(true)
        .from_reader(input.as_bytes());
    let headers = reader.headers()?.clone();
    let indexes = headers
        .iter()
        .enumerate()
        .filter_map(|(index, header)| field_for_header(header).map(|field| (field, index)))
        .collect::<BTreeMap<_, _>>();
    for required in ["sku", "description", "quantity", "unit_cost"] {
        if !indexes.contains_key(required) {
            return Err(CoreError::InvalidData(format!(
                "Required column missing: {}.",
                required.replace('_', " ")
            )));
        }
    }
    let mut items = Vec::new();
    for (index, record) in reader.records().enumerate() {
        let record = record?;
        if record.iter().all(|cell| cell.trim().is_empty()) {
            continue;
        }
        let values = indexes
            .iter()
            .filter_map(|(field, column)| {
                record
                    .get(*column)
                    .map(|value| (*field, value.to_string()))
            })
            .collect::<BTreeMap<_, _>>();
        let item = item_from_values(&values, index + 2)?;
        items.push(item);
    }
    if items.is_empty() {
        return Err(CoreError::InvalidData(
            "The CSV needs a header row and at least one item.".into(),
        ));
    }
    Ok(items)
}

pub fn parse_unstructured_text(text: &str) -> Result<Vec<InventoryItem>, CoreError> {
    let mut values = BTreeMap::<&str, String>::new();
    for line in text.lines().filter(|line| !line.trim().is_empty()) {
        let (label, value) = line.split_once(':').ok_or_else(|| {
            CoreError::InvalidData(
                "Text intake needs labeled lines such as 'SKU: A-100' and 'Quantity: 12'.".into(),
            )
        })?;
        if let Some(field) = field_for_header(label) {
            values.insert(field, value.trim().to_string());
        }
    }
    if values.is_empty() {
        return Err(CoreError::InvalidData(
            "No recognized inventory labels were found in the text.".into(),
        ));
    }
    let item = item_from_values(&values, 1)?;
    Ok(vec![item])
}

pub fn validate_workspace(workspace: &Workspace) -> Result<(), CoreError> {
    for (index, item) in workspace.items.iter().enumerate() {
        if item.sku.trim().is_empty() || item.description.trim().is_empty() {
            return Err(CoreError::InvalidData(format!(
                "Item {} needs a SKU and description.",
                index + 1
            )));
        }
        if item.quantity.is_none() || item.unit_cost.is_none() {
            return Err(CoreError::InvalidData(format!(
                "Item {} needs quantity and unit cost.",
                item.sku
            )));
        }
        for (field, value) in [
            ("quantity", item.quantity),
            ("unit cost", item.unit_cost),
            ("NRV per unit", item.nrv_per_unit),
            ("opening quantity", item.opening_quantity),
            ("opening value", item.opening_value),
            ("COGS", item.cogs),
            ("age in days", item.age_days),
            ("physical quantity", item.physical_quantity),
        ] {
            if value.is_some_and(|number| !number.is_finite()) {
                return Err(CoreError::InvalidData(format!(
                    "Item {} has a non-finite {field}.",
                    item.sku
                )));
            }
        }
    }
    Ok(())
}

pub fn analyze_item(item: &InventoryItem) -> ItemMetrics {
    let quantity = item.quantity.unwrap_or(0.0);
    let unit_cost = item.unit_cost.unwrap_or(0.0);
    let value = quantity * unit_cost;
    let nrv_value = item.nrv_per_unit.map(|nrv| quantity * nrv);
    let write_down = nrv_value.map(|nrv| (value - nrv).max(0.0));
    let opening_value =
        item.opening_value
            .or_else(|| item.opening_quantity.map(|opening| opening * unit_cost));
    let average_inventory = opening_value.map(|opening| (opening + value) / 2.0);
    let turnover = item.cogs.and_then(|cogs| {
        average_inventory.and_then(|average| {
            (average > 0.0).then_some(cogs / average)
        })
    });
    let variance = item.physical_quantity.map(|physical| physical - quantity);
    let mut flags = Vec::new();
    if quantity < 0.0 {
        flags.push(flag("negative-stock", "Negative stock", "high"));
    }
    if unit_cost < 0.0 {
        flags.push(flag("negative-cost", "Negative unit cost", "high"));
    }
    if write_down.is_some_and(|amount| amount > 0.005) {
        flags.push(flag("nrv-shortfall", "NRV below cost", "high"));
    }
    if let Some(age) = item.age_days.filter(|age| *age >= 180.0) {
        flags.push(flag(
            "aged-stock",
            "Aged stock",
            if age >= 365.0 { "high" } else { "medium" },
        ));
    }
    if variance.is_some_and(|amount| amount.abs() > 0.000001) {
        flags.push(flag("count-variance", "Count variance", "medium"));
    }
    ItemMetrics {
        value,
        nrv_value,
        write_down,
        opening_value,
        turnover,
        days_in_inventory: turnover.filter(|rate| *rate > 0.0).map(|rate| 365.0 / rate),
        variance,
        flags,
    }
}

fn flag(kind: &str, label: &str, severity: &str) -> ReviewFlag {
    ReviewFlag {
        kind: kind.into(),
        label: label.into(),
        severity: severity.into(),
    }
}

pub fn analyze_portfolio(items: &[InventoryItem]) -> PortfolioMetrics {
    let lines = items
        .iter()
        .cloned()
        .map(|item| AnalyzedLine {
            metrics: analyze_item(&item),
            item,
        })
        .collect::<Vec<_>>();
    let closing_value = lines.iter().map(|line| line.metrics.value).sum::<f64>();
    let potential_write_down = lines
        .iter()
        .map(|line| line.metrics.write_down.unwrap_or(0.0))
        .sum::<f64>();
    let has_complete_opening_data = !lines.is_empty()
        && lines
            .iter()
            .all(|line| line.metrics.opening_value.is_some() && line.item.cogs.is_some());
    let turnover = if has_complete_opening_data {
        let opening_value = lines
            .iter()
            .map(|line| line.metrics.opening_value.unwrap_or(0.0))
            .sum::<f64>();
        let cogs = lines
            .iter()
            .map(|line| line.item.cogs.unwrap_or(0.0))
            .sum::<f64>();
        let average_inventory = (opening_value + closing_value) / 2.0;
        (average_inventory > 0.0 && cogs > 0.0).then_some(cogs / average_inventory)
    } else {
        None
    };
    PortfolioMetrics {
        flagged_count: lines
            .iter()
            .filter(|line| !line.metrics.flags.is_empty())
            .count(),
        total_items: lines.len(),
        lines,
        closing_value,
        potential_write_down,
        turnover,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_item() -> InventoryItem {
        InventoryItem {
            sku: "A-1".into(),
            description: "Sample item".into(),
            category: "Hardware".into(),
            location: String::new(),
            supplier: String::new(),
            quantity: Some(10.0),
            unit_cost: Some(12.0),
            nrv_per_unit: Some(9.0),
            opening_quantity: Some(8.0),
            opening_value: None,
            cogs: Some(60.0),
            age_days: Some(200.0),
            physical_quantity: Some(9.0),
        }
    }

    #[test]
    fn analysis_calculates_value_write_down_turnover_and_flags() {
        let metrics = analyze_item(&sample_item());
        assert_eq!(metrics.value, 120.0);
        assert_eq!(metrics.write_down, Some(30.0));
        assert_eq!(metrics.opening_value, Some(96.0));
        assert_eq!(metrics.turnover, Some(60.0 / 108.0));
        assert_eq!(
            metrics.flags.iter().map(|flag| flag.kind.as_str()).collect::<Vec<_>>(),
            ["nrv-shortfall", "aged-stock", "count-variance"]
        );
    }

    #[test]
    fn csv_import_maps_headers_and_rejects_invalid_numbers() {
        let items = parse_inventory_csv(
            "item code,description,qty on hand,cost per unit,nrv\nA-1,Widget,2,10,8\n",
        )
        .unwrap();
        assert_eq!(items[0].sku, "A-1");
        assert_eq!(items[0].nrv_per_unit, Some(8.0));
        assert!(parse_inventory_csv(
            "sku,description,quantity,unit cost\nA-1,Widget,not-a-number,10\n"
        )
        .is_err());
    }

    #[test]
    fn text_intake_normalizes_labeled_values() {
        let items = parse_unstructured_text(
            "SKU: A-1\nDescription: Widget\nQuantity: 3\nUnit Cost: 4.50\nCategory: Tools",
        )
        .unwrap();
        assert_eq!(items[0].category, "Tools");
        assert_eq!(items[0].quantity, Some(3.0));
        assert!(parse_unstructured_text("A-1 - Widget, quantity 3").is_err());
    }

    #[test]
    fn workspace_rejects_non_finite_values() {
        let mut item = sample_item();
        item.quantity = Some(f64::INFINITY);
        let workspace = Workspace {
            items: vec![item],
            ..Workspace::default()
        };
        assert!(validate_workspace(&workspace).is_err());
    }
}
