use docx_rs::{Docx, Paragraph, Run};
use rust_xlsxwriter::{Color, Format, Workbook, XlsxError};
use serde::Deserialize;
use std::{fs::File, path::PathBuf};
use stocktake_core::{analyze_portfolio, validate_workspace, Workspace};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReportRequest {
    format: String,
    path: String,
    workspace: Workspace,
}

pub fn export(request: ReportRequest) -> Result<(), String> {
    validate_workspace(&request.workspace).map_err(|error| error.to_string())?;
    let path = PathBuf::from(&request.path);
    match request.format.as_str() {
        "xlsx"
            if path
                .extension()
                .is_some_and(|extension| extension == "xlsx") =>
        {
            write_xlsx(&path, &request.workspace)
        }
        "docx"
            if path
                .extension()
                .is_some_and(|extension| extension == "docx") =>
        {
            write_docx(&path, &request.workspace)
        }
        "xlsx" | "docx" => {
            Err("Choose a destination with the matching .xlsx or .docx extension.".into())
        }
        other => Err(format!("Unsupported report format: {other}")),
    }
}

fn write_xlsx(path: &std::path::Path, workspace: &Workspace) -> Result<(), String> {
    let result = (|| -> Result<(), XlsxError> {
        let portfolio = analyze_portfolio(&workspace.items);
        let mut workbook = Workbook::new();
        let header = Format::new()
            .set_bold()
            .set_background_color(Color::RGB(0xE3E3E3));
        {
            let summary = workbook.add_worksheet();
            summary.set_name("Summary")?;
            summary.write_string(0, 0, "Stocktake inventory findings")?;
            summary.write_string_with_format(2, 0, "Measure", &header)?;
            summary.write_string_with_format(2, 1, "Value", &header)?;
            summary.write_string(3, 0, "Total items")?;
            summary.write_number(3, 1, portfolio.total_items as f64)?;
            summary.write_string(4, 0, "Items with review flags")?;
            summary.write_number(4, 1, portfolio.flagged_count as f64)?;
            summary.write_string(5, 0, "Closing stock value (currency not specified)")?;
            summary.write_number(5, 1, portfolio.closing_value)?;
            summary.write_string(6, 0, "Potential NRV write-down (indicative)")?;
            summary.write_number(6, 1, portfolio.potential_write_down)?;
            if let Some(turnover) = portfolio.turnover {
                summary.write_string(7, 0, "Inventory turnover")?;
                summary.write_number(7, 1, turnover)?;
            }
            summary.write_string(
                9,
                0,
                "Screening output only. Verify source data, currency, assumptions, and applicable accounting policy.",
            )?;
        }
        {
            let inventory = workbook.add_worksheet();
            inventory.set_name("Inventory detail")?;
            let headers = [
                "SKU",
                "Description",
                "Category",
                "Quantity",
                "Unit cost",
                "Closing value",
                "NRV per unit",
                "Potential write-down",
                "Age (days)",
                "Count variance",
                "Review flags",
            ];
            for (column, name) in headers.iter().enumerate() {
                inventory.write_string_with_format(0, column as u16, *name, &header)?;
            }
            for (row, line) in portfolio.lines.iter().enumerate() {
                let row = row as u32 + 1;
                inventory.write_string(row, 0, &line.item.sku)?;
                inventory.write_string(row, 1, &line.item.description)?;
                inventory.write_string(row, 2, &line.item.category)?;
                write_optional_number(&mut *inventory, row, 3, line.item.quantity)?;
                write_optional_number(&mut *inventory, row, 4, line.item.unit_cost)?;
                inventory.write_number(row, 5, line.metrics.value)?;
                write_optional_number(&mut *inventory, row, 6, line.item.nrv_per_unit)?;
                write_optional_number(&mut *inventory, row, 7, line.metrics.write_down)?;
                write_optional_number(&mut *inventory, row, 8, line.item.age_days)?;
                write_optional_number(&mut *inventory, row, 9, line.metrics.variance)?;
                let flags = line
                    .metrics
                    .flags
                    .iter()
                    .map(|flag| flag.label.as_str())
                    .collect::<Vec<_>>()
                    .join("; ");
                inventory.write_string(row, 10, flags)?;
            }
            inventory.autofit();
        }
        workbook.save(path)
    })();
    result.map_err(|error| format!("Could not write XLSX report: {error}"))
}

fn write_optional_number(
    worksheet: &mut rust_xlsxwriter::Worksheet,
    row: u32,
    column: u16,
    value: Option<f64>,
) -> Result<(), XlsxError> {
    if let Some(value) = value {
        worksheet.write_number(row, column, value)?;
    }
    Ok(())
}

fn write_docx(path: &std::path::Path, workspace: &Workspace) -> Result<(), String> {
    let portfolio = analyze_portfolio(&workspace.items);
    let mut document = Docx::new()
        .add_paragraph(
            Paragraph::new().add_run(Run::new().add_text("Stocktake — Inventory findings")),
        )
        .add_paragraph(Paragraph::new().add_run(Run::new().add_text(format!(
            "{} inventory lines; {} items with review flags.",
            portfolio.total_items, portfolio.flagged_count
        ))))
        .add_paragraph(Paragraph::new().add_run(Run::new().add_text(format!(
            "Closing stock value: {:.2} (currency not specified).",
            portfolio.closing_value
        ))))
        .add_paragraph(Paragraph::new().add_run(Run::new().add_text(format!(
            "Potential NRV write-down: {:.2} (indicative).",
            portfolio.potential_write_down
        ))));
    for line in portfolio
        .lines
        .iter()
        .filter(|line| !line.metrics.flags.is_empty())
    {
        let flags = line
            .metrics
            .flags
            .iter()
            .map(|flag| flag.label.as_str())
            .collect::<Vec<_>>()
            .join(", ");
        document = document.add_paragraph(Paragraph::new().add_run(Run::new().add_text(format!(
            "{} — {}: {}. Client clarification: {}",
            line.item.sku,
            line.item.description,
            flags,
            workspace
                .clarifications
                .get(&line.item.sku)
                .map(|clarification| clarification.note.as_str())
                .filter(|note| !note.is_empty())
                .unwrap_or("Pending")
        ))));
    }
    document = document.add_paragraph(Paragraph::new().add_run(Run::new().add_text(
        "Preparation draft only. Verify source evidence, currency, assumptions, and applicable accounting policy. This report is not an audit opinion.",
    )));
    let file =
        File::create(path).map_err(|error| format!("Could not create DOCX report: {error}"))?;
    document
        .build()
        .pack(file)
        .map_err(|error| format!("Could not write DOCX report: {error}"))
}

#[cfg(test)]
mod tests {
    use super::{export, ReportRequest};
    use stocktake_core::Workspace;

    #[test]
    fn exports_valid_xlsx_and_docx_files() {
        let directory = tempfile::tempdir().unwrap();
        let item = stocktake_core::parse_inventory_csv(
            "sku,description,quantity,unit_cost,nrv\nA-1,Widget,2,10,8\n",
        )
        .unwrap()
        .remove(0);
        for (format, extension) in [("xlsx", "xlsx"), ("docx", "docx")] {
            let path = directory.path().join(format!("report.{extension}"));
            export(ReportRequest {
                format: format.into(),
                path: path.to_string_lossy().into_owned(),
                workspace: Workspace {
                    items: vec![item.clone()],
                    ..Workspace::default()
                },
            })
            .unwrap();
            let bytes = std::fs::read(path).unwrap();
            assert!(bytes.starts_with(b"PK"));
        }
    }

    #[test]
    fn rejects_mismatched_report_extension() {
        let error = export(ReportRequest {
            format: "xlsx".into(),
            path: "report.docx".into(),
            workspace: Workspace::default(),
        })
        .unwrap_err();
        assert!(error.contains("matching"));
    }
}
