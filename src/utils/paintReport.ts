import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  Table,
  TableRow,
  TableCell,
  AlignmentType,
  WidthType,
  BorderStyle,
  Header,
  Footer,
  PageNumber,
  PageOrientation,
  ImageRun
} from "docx";
import { jsPDF } from "jspdf";
import { InventoryItem } from "../types";

export interface PaintReportOptions {
  reportDate: string;
  preparedBy: string;
  department: string;
  stockFilter: "All" | "InStock" | "Low" | "Out";
  categoryFilter: string;
  storeType?: "Paint" | "WarehousePaint" | "OrderedPaint";
}

function getReportLabels(storeType?: "Paint" | "WarehousePaint" | "OrderedPaint") {
  const isWarehouse = storeType === "WarehousePaint";
  const isOrdered = storeType === "OrderedPaint";
  const hideLocationColumn = isWarehouse || isOrdered;
  return {
    isWarehouse,
    isOrdered,
    hideLocationColumn,
    englishTitle: isWarehouse
      ? "CURRENT WAREHOUSE PAINT STOCK DATA REPORT"
      : isOrdered
      ? "CURRENT ORDERED PAINT STOCK DATA REPORT"
      : "CURRENT PAINT STORE DATA REPORT",
    chineseTitle: isWarehouse
      ? "仓库油漆当前库存数据报告"
      : isOrdered
      ? "已订购油漆当前库存数据报告"
      : "油漆库当前库存数据报告",
    shortHeaderLabel: isWarehouse
      ? "WAREHOUSE PAINT STOCK REPORT"
      : isOrdered
      ? "ORDERED PAINT STOCK REPORT"
      : "CURRENT PAINT DATA REPORT",
    ledgerHeading: isWarehouse
      ? "CURRENT WAREHOUSE PAINT STOCK LEDGER (仓库油漆当前库存明细)"
      : isOrdered
      ? "CURRENT ORDERED PAINT STOCK LEDGER (已订购油漆库存明细)"
      : "CURRENT PAINT STORE INVENTORY LEDGER (当前油漆库存明细)",
    footerStoreName: isWarehouse
      ? "WAREHOUSE PAINT STOCK DATA REPORT"
      : isOrdered
      ? "ORDERED PAINT STOCK DATA REPORT"
      : "PAINT STORE DATA REPORT",
    footerShortName: isWarehouse
      ? "Warehouse Paint Stock Report"
      : isOrdered
      ? "Ordered Paint Stock Report"
      : "Paint Store Report",
    filePrefix: isWarehouse
      ? "Warehouse_Paint_Stock_Data_Report"
      : isOrdered
      ? "Ordered_Paint_Stock_Data_Report"
      : "Paint_Store_Data_Report",
    storeControlLabel: isWarehouse
      ? "WAREHOUSE PAINT STOCK CONTROL"
      : isOrdered
      ? "ORDERED PAINT STOCK CONTROL"
      : "PAINT STORE INVENTORY CONTROL"
  };
}

const LEFT_LOGO_URL = "/assets/aistudio/image_5c4548ed.png";
const RIGHT_LOGO_URL = "/assets/aistudio/image_1d531646.png";

async function loadLogoImage(url: string): Promise<{
  bytes: Uint8Array;
  dataUrl: string;
  aspectRatio: number;
} | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Failed to read logo"));
      reader.readAsDataURL(blob);
    });

    const aspectRatio = await new Promise<number>((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve(img.naturalWidth / img.naturalHeight);
        } else {
          resolve(3.8);
        }
      };
      img.onerror = () => resolve(3.8);
      img.src = dataUrl;
    });

    return { bytes, dataUrl, aspectRatio };
  } catch {
    return null;
  }
}

const COLOR_PRIMARY = "002B49"; // SPIC Deep Navy
const COLOR_ACCENT = "D97706";  // Industrial Amber
const COLOR_BORDER = "94A3B8";  // Slate Border
const COLOR_LIGHT_BG = "F1F5F9";
const COLOR_TEXT = "1E293B";
const COLOR_MUTED = "475569";
const COLOR_GREEN = "047857";
const COLOR_RED = "B91C1C";

export function getStockStatusLabel(item: InventoryItem): "In Stock" | "Low Stock" | "Out of Stock" {
  if (item.quantity === 0) return "Out of Stock";
  if (item.quantity <= item.minStock) return "Low Stock";
  return "In Stock";
}

export function summarizeVolumeByUnit(items: InventoryItem[]): { unit: string; total: number }[] {
  const totals = new Map<string, number>();
  for (const item of items) {
    const unitKey = (item.unit || "unit").trim();
    totals.set(unitKey, (totals.get(unitKey) || 0) + item.quantity);
  }
  return Array.from(totals.entries()).map(([unit, total]) => ({ unit, total }));
}

function createCell(
  content: Paragraph[],
  options?: {
    bg?: string;
    widthPct?: number;
    span?: number;
  }
): TableCell {
  return new TableCell({
    children: content,
    shading: options?.bg ? { fill: options.bg } : undefined,
    width: options?.widthPct ? { size: options.widthPct, type: WidthType.PERCENTAGE } : undefined,
    columnSpan: options?.span,
    margins: {
      top: 90,
      bottom: 90,
      left: 110,
      right: 110
    }
  });
}

function createPara(
  text: string,
  size = 18,
  isBold = false,
  color = COLOR_TEXT,
  italic = false,
  align: (typeof AlignmentType)[keyof typeof AlignmentType] = AlignmentType.LEFT
): Paragraph {
  return new Paragraph({
    alignment: align,
    spacing: { before: 30, after: 30 },
    children: [
      new TextRun({
        text,
        size,
        bold: isBold,
        italics: italic,
        color,
        font: "Arial"
      })
    ]
  });
}

export async function downloadPaintWordReport(
  paintItems: InventoryItem[],
  options: PaintReportOptions
) {
  const labels = getReportLabels(options.storeType);
  const [leftLogo, rightLogo] = await Promise.all([
    loadLogoImage(LEFT_LOGO_URL),
    loadLogoImage(RIGHT_LOGO_URL)
  ]);
  const inStockCount = paintItems.filter((i) => i.quantity > i.minStock).length;
  const lowStockCount = paintItems.filter((i) => i.quantity > 0 && i.quantity <= i.minStock).length;
  const outStockCount = paintItems.filter((i) => i.quantity === 0).length;
  const volumeSummary = summarizeVolumeByUnit(paintItems)
    .map((v) => `${v.total} ${v.unit}`)
    .join("  |  ") || "0";

  const leftLogoHeight = 36;
  const leftLogoWidth = Math.round(leftLogoHeight * (leftLogo?.aspectRatio || 3.8));
  const rightLogoHeight = 32;
  const rightLogoWidth = Math.round(rightLogoHeight * (rightLogo?.aspectRatio || 6.5));

  const leftHeaderChildren = leftLogo
    ? [
        new Paragraph({
          spacing: { before: 20, after: 20 },
          children: [
            new ImageRun({
              data: leftLogo.bytes,
              transformation: {
                width: leftLogoWidth,
                height: leftLogoHeight
              },
              type: "png"
            })
          ]
        })
      ]
    : [
        createPara("COMPREHENSIVE MD ANTI CORROSION", 18, true, COLOR_PRIMARY),
        createPara(labels.storeControlLabel, 15, true, COLOR_MUTED)
      ];

  const rightHeaderChildren = rightLogo
    ? [
        new Paragraph({
          alignment: AlignmentType.RIGHT,
          spacing: { before: 20, after: 20 },
          children: [
            new ImageRun({
              data: rightLogo.bytes,
              transformation: {
                width: rightLogoWidth,
                height: rightLogoHeight
              },
              type: "png"
            })
          ]
        })
      ]
    : [
        createPara("CHINA POWER HUB GENERATION COMPANY (PVT.) LIMITED", 15, true, COLOR_PRIMARY, false, AlignmentType.RIGHT),
        createPara(`${labels.shortHeaderLabel}  |  ${options.reportDate}`, 14, true, COLOR_ACCENT, false, AlignmentType.RIGHT)
      ];

  const reportHeader = new Header({
    children: [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: {
          top: { style: BorderStyle.NONE, size: 0, color: "auto" },
          bottom: { style: BorderStyle.SINGLE, size: 12, color: COLOR_PRIMARY },
          left: { style: BorderStyle.NONE, size: 0, color: "auto" },
          right: { style: BorderStyle.NONE, size: 0, color: "auto" }
        },
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: leftHeaderChildren
              }),
              new TableCell({
                width: { size: 50, type: WidthType.PERCENTAGE },
                children: rightHeaderChildren
              })
            ]
          })
        ]
      })
    ]
  });

  const reportFooter = new Footer({
    children: [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 100 },
        children: [
          new TextRun({
            children: [
              `COMPREHENSIVE MD ANTI CORROSION — ${labels.footerStoreName}   |   Page `,
              PageNumber.CURRENT,
              " of ",
              PageNumber.TOTAL_PAGES,
              `   |   Generated ${new Date().toLocaleDateString()}`
            ],
            size: 16,
            font: "Arial",
            color: COLOR_MUTED
          })
        ]
      })
    ]
  });

  const docElements: (Paragraph | Table)[] = [];

  // Title Block
  docElements.push(
    createPara(labels.englishTitle, 30, true, COLOR_PRIMARY, false, AlignmentType.CENTER),
    createPara(labels.chineseTitle, 22, true, COLOR_MUTED, false, AlignmentType.CENTER),
    new Paragraph({ spacing: { before: 120, after: 120 } })
  );

  // Metadata Table
  docElements.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          children: [
            createCell([createPara("Report Date / 报告日期", 17, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG, widthPct: 24 }),
            createCell([createPara(options.reportDate, 17, true, COLOR_TEXT)], { widthPct: 26 }),
            createCell([createPara("Department / 部门", 17, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG, widthPct: 24 }),
            createCell([createPara(options.department || "Anti Corrosion Department", 17, false, COLOR_TEXT)], { widthPct: 26 })
          ]
        }),
        new TableRow({
          children: [
            createCell([createPara("Prepared By / 制表人", 17, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG }),
            createCell([createPara(options.preparedBy || "Anti Corrosion Officer", 17, false, COLOR_TEXT)]),
            createCell([createPara("Scope / 筛选范围", 17, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG }),
            createCell([createPara(`${options.categoryFilter} | ${options.stockFilter === "All" ? "All Stock Levels" : options.stockFilter}`, 17, false, COLOR_TEXT)])
          ]
        }),
        new TableRow({
          children: [
            createCell([createPara("Stock Breakdown / 库存统计", 17, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG }),
            createCell([
              createPara(
                `Total SKUs: ${paintItems.length}   |   In Stock: ${inStockCount}   |   Low Stock: ${lowStockCount}   |   Out of Stock: ${outStockCount}`,
                17,
                true,
                COLOR_TEXT
              )
            ], { span: 3 })
          ]
        }),
        new TableRow({
          children: [
            createCell([createPara("Total Current Volume / 总量", 17, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG }),
            createCell([createPara(volumeSummary, 17, true, COLOR_ACCENT)], { span: 3 })
          ]
        })
      ]
    }),
    new Paragraph({ spacing: { before: 180, after: 100 } })
  );

  // Paint Inventory Table
  docElements.push(
    createPara(labels.ledgerHeading, 21, true, COLOR_PRIMARY),
    new Paragraph({ spacing: { after: 80 } })
  );

  const tableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        createCell([createPara("SR.NO", 16, true, COLOR_PRIMARY, false, AlignmentType.CENTER)], { bg: COLOR_LIGHT_BG, widthPct: 6 }),
        createCell([createPara("Paint Product & Notes\n产品名称与备注", 16, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG, widthPct: 26 }),
        createCell([createPara("SKU / Code\n编码", 16, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG, widthPct: 12 }),
        createCell([createPara("Category\n类别", 16, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG, widthPct: 10 }),
        createCell([createPara("Current Qty\n当前数量", 16, true, COLOR_PRIMARY, false, AlignmentType.RIGHT)], { bg: COLOR_LIGHT_BG, widthPct: 11 }),
        createCell([createPara("Min Stock\n最低库存", 16, true, COLOR_PRIMARY, false, AlignmentType.RIGHT)], { bg: COLOR_LIGHT_BG, widthPct: 9 }),
        createCell([createPara("Status\n状态", 16, true, COLOR_PRIMARY, false, AlignmentType.CENTER)], { bg: COLOR_LIGHT_BG, widthPct: 10 }),
        createCell([createPara(labels.hideLocationColumn ? "Supplier\n供应商" : "Location / Supplier\n存放位置与供应商", 16, true, COLOR_PRIMARY)], { bg: COLOR_LIGHT_BG, widthPct: 16 })
      ]
    })
  ];

  if (paintItems.length === 0) {
    tableRows.push(
      new TableRow({
        children: [
          createCell([createPara("No paint inventory items match the selected report filters.", 17, false, COLOR_MUTED, true, AlignmentType.CENTER)], { span: 8 })
        ]
      })
    );
  } else {
    paintItems.forEach((item, idx) => {
      const status = getStockStatusLabel(item);
      const statusColor = status === "Out of Stock" ? COLOR_RED : status === "Low Stock" ? COLOR_ACCENT : COLOR_GREEN;
      const nameParas = [createPara(item.name, 17, true, COLOR_TEXT)];
      if (item.notes) {
        nameParas.push(createPara(item.notes, 14, false, COLOR_MUTED, true));
      }

      tableRows.push(
        new TableRow({
          children: [
            createCell([createPara(String(idx + 1), 16, true, COLOR_TEXT, false, AlignmentType.CENTER)]),
            createCell(nameParas),
            createCell([createPara(item.sku || "N/A", 16, false, COLOR_TEXT)]),
            createCell([createPara(item.category || "Coatings", 16, false, COLOR_TEXT)]),
            createCell([createPara(`${item.quantity} ${item.unit}`, 17, true, statusColor, false, AlignmentType.RIGHT)]),
            createCell([createPara(`${item.minStock} ${item.unit}`, 16, false, COLOR_MUTED, false, AlignmentType.RIGHT)]),
            createCell([createPara(status.toUpperCase(), 15, true, statusColor, false, AlignmentType.CENTER)]),
            createCell(
              labels.hideLocationColumn
                ? [createPara(item.supplier || "N/A", 15, false, COLOR_TEXT)]
                : [
                    createPara(item.location || "Unspecified", 15, false, COLOR_TEXT),
                    createPara(item.supplier || "N/A", 14, false, COLOR_MUTED, true)
                  ]
            )
          ]
        })
      );
    });
  }

  docElements.push(
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: tableRows
    })
  );

  // Sign-off Block
  docElements.push(
    new Paragraph({ spacing: { before: 280, after: 80 } }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: {
        top: { style: BorderStyle.NONE, size: 0, color: "auto" },
        bottom: { style: BorderStyle.NONE, size: 0, color: "auto" },
        left: { style: BorderStyle.NONE, size: 0, color: "auto" },
        right: { style: BorderStyle.NONE, size: 0, color: "auto" },
        insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "auto" },
        insideVertical: { style: BorderStyle.NONE, size: 0, color: "auto" }
      },
      rows: [
        new TableRow({
          children: [
            createCell([
              createPara("_____________________________", 16, false, COLOR_TEXT, false, AlignmentType.CENTER),
              createPara("Prepared By / 制表人", 16, true, COLOR_PRIMARY, false, AlignmentType.CENTER)
            ], { widthPct: 33 }),
            createCell([
              createPara("_____________________________", 16, false, COLOR_TEXT, false, AlignmentType.CENTER),
              createPara("Store Keeper / 库管员", 16, true, COLOR_PRIMARY, false, AlignmentType.CENTER)
            ], { widthPct: 34 }),
            createCell([
              createPara("_____________________________", 16, false, COLOR_TEXT, false, AlignmentType.CENTER),
              createPara("Site Engineer / 审批人", 16, true, COLOR_PRIMARY, false, AlignmentType.CENTER)
            ], { widthPct: 33 })
          ]
        })
      ]
    })
  );

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE
            },
            margin: {
              top: 900,
              bottom: 900,
              left: 720,
              right: 720
            }
          }
        },
        headers: { default: reportHeader },
        footers: { default: reportFooter },
        children: docElements
      }
    ]
  });

  const blob = await Packer.toBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${labels.filePrefix}_${options.reportDate || new Date().toISOString().split("T")[0]}.docx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function downloadPaintPdfReport(
  paintItems: InventoryItem[],
  options: PaintReportOptions
) {
  const labels = getReportLabels(options.storeType);
  const [leftLogo, rightLogo] = await Promise.all([
    loadLogoImage(LEFT_LOGO_URL),
    loadLogoImage(RIGHT_LOGO_URL)
  ]);
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4"
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  let y = 28;

  const drawHeaderFooterAllPages = () => {
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);

      if (leftLogo?.dataUrl) {
        const logoH = 11.5;
        const logoW = logoH * leftLogo.aspectRatio;
        doc.addImage(leftLogo.dataUrl, "PNG", margin, 5.5, logoW, logoH, undefined, "FAST");
      } else {
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(0, 43, 73);
        doc.text("COMPREHENSIVE MD ANTI CORROSION", margin, 12.5);
      }

      if (rightLogo?.dataUrl) {
        const rLogoH = 10.5;
        const rLogoW = rLogoH * rightLogo.aspectRatio;
        doc.addImage(rightLogo.dataUrl, "PNG", pageWidth - margin - rLogoW, 6, rLogoW, rLogoH, undefined, "FAST");
      } else {
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8.5);
        doc.setTextColor(0, 43, 73);
        doc.text("CHINA POWER HUB GENERATION COMPANY (PVT.) LIMITED", pageWidth - margin, 10.5, { align: "right" });

        doc.setFont("Helvetica", "bold");
        doc.setFontSize(8);
        doc.setTextColor(217, 119, 6);
        doc.text(labels.shortHeaderLabel, pageWidth - margin, 15, { align: "right" });
      }

      doc.setDrawColor(0, 43, 73);
      doc.setLineWidth(0.5);
      doc.line(margin, 18.5, pageWidth - margin, 18.5);
      doc.setLineWidth(0.2);

      // Footer
      doc.setDrawColor(203, 213, 225);
      doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `Comprehensive MD Anti Corrosion — ${labels.footerShortName} | Prepared by: ${options.preparedBy || "Officer"} (${options.department || "Anti Corrosion"})`,
        margin,
        pageHeight - 8
      );
      doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: "right" });
    }
  };

  const checkPageBreak = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - 18) {
      doc.addPage();
      y = 26;
      return true;
    }
    return false;
  };

  // Document Title
  doc.setFont("Helvetica", "bold");
  doc.setFontSize(15);
  doc.setTextColor(0, 43, 73);
  doc.text(labels.englishTitle, pageWidth / 2, y, { align: "center" });
  y += 5.5;

  doc.setFont("Helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Report Date: ${options.reportDate}   |   Department: ${options.department || "Anti Corrosion Department"}   |   Scope: ${options.categoryFilter} (${options.stockFilter})`,
    pageWidth / 2,
    y,
    { align: "center" }
  );
  y += 7;

  // Summary KPI Box
  const inStockCount = paintItems.filter((i) => i.quantity > i.minStock).length;
  const lowStockCount = paintItems.filter((i) => i.quantity > 0 && i.quantity <= i.minStock).length;
  const outStockCount = paintItems.filter((i) => i.quantity === 0).length;
  const volumeSummary = summarizeVolumeByUnit(paintItems)
    .map((v) => `${v.total} ${v.unit}`)
    .join(" | ") || "0";

  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.rect(margin, y, pageWidth - margin * 2, 14, "FD");

  doc.setFont("Helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(0, 43, 73);
  doc.text(`Total SKUs: ${paintItems.length}`, margin + 4, y + 5.5);
  doc.setTextColor(4, 120, 87);
  doc.text(`In Stock: ${inStockCount}`, margin + 46, y + 5.5);
  doc.setTextColor(217, 119, 6);
  doc.text(`Low Stock: ${lowStockCount}`, margin + 84, y + 5.5);
  doc.setTextColor(185, 28, 28);
  doc.text(`Out of Stock: ${outStockCount}`, margin + 124, y + 5.5);

  doc.setTextColor(30, 41, 59);
  doc.text(`Total Volume: ${volumeSummary}`, margin + 4, y + 11);
  y += 19;

  // Section 1 Table
  const colWidths = [12, 74, 34, 24, 26, 22, 26, 55]; // Sum = 273mm (A4 landscape 297 - 24 = 273)
  const headers = [
    "SR",
    "PAINT PRODUCT / NOTES",
    "SKU / CODE",
    "CATEGORY",
    "CURRENT QTY",
    "MIN STOCK",
    "STATUS",
    labels.hideLocationColumn ? "SUPPLIER" : "LOCATION / SUPPLIER"
  ];

  const drawTableHeader = () => {
    doc.setFillColor(0, 43, 73);
    doc.rect(margin, y, pageWidth - margin * 2, 7.5, "F");
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);

    let x = margin;
    headers.forEach((h, idx) => {
      const align = idx === 0 ? "center" : idx === 4 || idx === 5 ? "right" : idx === 6 ? "center" : "left";
      const textX = align === "center" ? x + colWidths[idx] / 2 : align === "right" ? x + colWidths[idx] - 2 : x + 2;
      doc.text(h, textX, y + 5, { align });
      x += colWidths[idx];
    });
    y += 7.5;
  };

  drawTableHeader();

  if (paintItems.length === 0) {
    doc.setDrawColor(203, 213, 225);
    doc.rect(margin, y, pageWidth - margin * 2, 10, "D");
    doc.setFont("Helvetica", "italic");
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text("No paint inventory items match the selected filters.", pageWidth / 2, y + 6.5, { align: "center" });
    y += 12;
  } else {
    paintItems.forEach((item, index) => {
      const nameLines = doc.splitTextToSize(item.name, colWidths[1] - 4);
      const noteLines = item.notes ? doc.splitTextToSize(item.notes, colWidths[1] - 4).slice(0, 2) : [];
      const locLines = doc.splitTextToSize(
        labels.hideLocationColumn
          ? item.supplier || "N/A"
          : `${item.location || "Unspecified"} (${item.supplier || "N/A"})`,
        colWidths[7] - 4
      );
      const maxLines = Math.max(nameLines.length + noteLines.length, locLines.length, 1);
      const rowHeight = Math.max(8.5, maxLines * 3.8 + 4);

      if (checkPageBreak(rowHeight + 4)) {
        drawTableHeader();
      }

      if (index % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, pageWidth - margin * 2, rowHeight, "F");
      }

      doc.setDrawColor(203, 213, 225);
      doc.rect(margin, y, pageWidth - margin * 2, rowHeight, "D");

      // Vertical cell lines
      let vx = margin;
      for (let c = 0; c < colWidths.length - 1; c++) {
        vx += colWidths[c];
        doc.line(vx, y, vx, y + rowHeight);
      }

      const status = getStockStatusLabel(item);
      let x = margin;

      // SR
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(30, 41, 59);
      doc.text(String(index + 1), x + colWidths[0] / 2, y + 5, { align: "center" });
      x += colWidths[0];

      // Name + Notes
      doc.setFont("Helvetica", "bold");
      doc.text(nameLines, x + 2, y + 4.5);
      if (noteLines.length > 0) {
        doc.setFont("Helvetica", "italic");
        doc.setFontSize(6.5);
        doc.setTextColor(100, 116, 139);
        doc.text(noteLines, x + 2, y + 4.5 + nameLines.length * 3.6);
      }
      x += colWidths[1];

      // SKU
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text((item.sku || "N/A").substring(0, 20), x + 2, y + 5);
      x += colWidths[2];

      // Category
      doc.text((item.category || "Coatings").substring(0, 14), x + 2, y + 5);
      x += colWidths[3];

      // Current Qty
      doc.setFont("Helvetica", "bold");
      if (status === "Out of Stock") doc.setTextColor(185, 28, 28);
      else if (status === "Low Stock") doc.setTextColor(217, 119, 6);
      else doc.setTextColor(4, 120, 87);
      doc.text(`${item.quantity} ${item.unit}`, x + colWidths[4] - 2, y + 5, { align: "right" });
      x += colWidths[4];

      // Min Stock
      doc.setFont("Helvetica", "normal");
      doc.setTextColor(71, 85, 105);
      doc.text(`${item.minStock} ${item.unit}`, x + colWidths[5] - 2, y + 5, { align: "right" });
      x += colWidths[5];

      // Status
      doc.setFont("Helvetica", "bold");
      if (status === "Out of Stock") doc.setTextColor(185, 28, 28);
      else if (status === "Low Stock") doc.setTextColor(217, 119, 6);
      else doc.setTextColor(4, 120, 87);
      doc.text(status.toUpperCase(), x + colWidths[6] / 2, y + 5, { align: "center" });
      x += colWidths[6];

      // Location / Supplier
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(7);
      doc.setTextColor(51, 65, 85);
      doc.text(locLines, x + 2, y + 4.5);

      y += rowHeight;
    });
  }

  // Signature strip
  y += 12;
  checkPageBreak(18);
  const sigWidth = (pageWidth - margin * 2) / 3;
  const sigLabels = ["Prepared By / Formulated", "Store Keeper / Receiver", "Site Engineer / Approval"];
  sigLabels.forEach((label, idx) => {
    const sx = margin + sigWidth * idx + 12;
    doc.setDrawColor(30, 41, 59);
    doc.line(sx, y + 6, sx + sigWidth - 24, y + 6);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(0, 43, 73);
    doc.text(label, margin + sigWidth * idx + sigWidth / 2, y + 11, { align: "center" });
  });

  drawHeaderFooterAllPages();
  doc.save(`${labels.filePrefix}_${options.reportDate || new Date().toISOString().split("T")[0]}.pdf`);
}

export function downloadPaintCsvReport(
  paintItems: InventoryItem[],
  options: PaintReportOptions
) {
  const labels = getReportLabels(options.storeType);
  const escapeCsv = (val: string | number) => {
    const s = String(val ?? "").replace(/"/g, '""');
    return s.includes(",") || s.includes("\n") || s.includes('"') ? `"${s}"` : s;
  };

  const lines: string[] = [];
  lines.push(`COMPREHENSIVE MD ANTI CORROSION - ${labels.englishTitle}`);
  lines.push(`Report Date,${escapeCsv(options.reportDate)},Department,${escapeCsv(options.department)},Prepared By,${escapeCsv(options.preparedBy)}`);
  lines.push("");
  lines.push(
    (labels.hideLocationColumn
      ? [
          "Sr. No",
          "Paint Product Name",
          "SKU / Batch Code",
          "Category",
          "Current Quantity",
          "Unit",
          "Minimum Stock",
          "Stock Status",
          "Supplier",
          "Notes / Batch Details"
        ]
      : [
          "Sr. No",
          "Paint Product Name",
          "SKU / Batch Code",
          "Category",
          "Current Quantity",
          "Unit",
          "Minimum Stock",
          "Stock Status",
          "Storage Location",
          "Supplier",
          "Notes / Batch Details"
        ]
    ).join(",")
  );

  paintItems.forEach((item, idx) => {
    const rowValues = labels.hideLocationColumn
      ? [
          idx + 1,
          item.name,
          item.sku || "N/A",
          item.category,
          item.quantity,
          item.unit,
          item.minStock,
          getStockStatusLabel(item),
          item.supplier || "N/A",
          item.notes || ""
        ]
      : [
          idx + 1,
          item.name,
          item.sku || "N/A",
          item.category,
          item.quantity,
          item.unit,
          item.minStock,
          getStockStatusLabel(item),
          item.location || "Unspecified",
          item.supplier || "N/A",
          item.notes || ""
        ];
    lines.push(rowValues.map(escapeCsv).join(","));
  });

  const bom = "\uFEFF";
  const blob = new Blob([bom + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${labels.filePrefix}_${options.reportDate || new Date().toISOString().split("T")[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
