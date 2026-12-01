import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, FileText, Printer, X } from "lucide-react";
import { InventoryItem } from "../types";
import {
  downloadPaintCsvReport,
  downloadPaintPdfReport,
  downloadPaintWordReport,
  getStockStatusLabel,
  PaintReportOptions,
  summarizeVolumeByUnit
} from "../utils/paintReport";

interface PaintDataReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  paintItems: InventoryItem[];
  categories: string[];
  storeType?: "Paint" | "WarehousePaint" | "OrderedPaint";
}

export default function PaintDataReportModal({
  isOpen,
  onClose,
  paintItems,
  categories,
  storeType = "Paint"
}: PaintDataReportModalProps) {
  const isWarehouse = storeType === "WarehousePaint";
  const isOrdered = storeType === "OrderedPaint";
  const hideLocationColumn = isWarehouse || isOrdered;
  const todayStr = new Date().toISOString().split("T")[0];

  const [reportDate, setReportDate] = useState<string>(todayStr);
  const [preparedBy, setPreparedBy] = useState<string>("Mansoor Ahmed (Anti Corrosion Officer)");
  const [department, setDepartment] = useState<string>("Anti Corrosion Department");
  const [stockFilter, setStockFilter] = useState<"All" | "InStock" | "Low" | "Out">("All");
  const [categoryFilter, setCategoryFilter] = useState<string>("All");
  const [isExportingWord, setIsExportingWord] = useState<boolean>(false);
  const [exportStatusMsg, setExportStatusMsg] = useState<string>("");

  const filteredPaintItems = useMemo(() => {
    return paintItems
      .filter((item) => {
        if (categoryFilter !== "All" && item.category !== categoryFilter) return false;
        if (stockFilter === "InStock" && item.quantity <= item.minStock) return false;
        if (stockFilter === "Low" && !(item.quantity > 0 && item.quantity <= item.minStock)) return false;
        if (stockFilter === "Out" && item.quantity !== 0) return false;
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [paintItems, categoryFilter, stockFilter]);

  const reportSummary = useMemo(() => {
    const totalSkus = filteredPaintItems.length;
    const inStock = filteredPaintItems.filter((i) => i.quantity > i.minStock).length;
    const lowStock = filteredPaintItems.filter((i) => i.quantity > 0 && i.quantity <= i.minStock).length;
    const outOfStock = filteredPaintItems.filter((i) => i.quantity === 0).length;
    const volumes = summarizeVolumeByUnit(filteredPaintItems);
    return { totalSkus, inStock, lowStock, outOfStock, volumes };
  }, [filteredPaintItems]);

  const reportOptions: PaintReportOptions = {
    reportDate,
    preparedBy: preparedBy.trim() || "Anti Corrosion Officer",
    department: department.trim() || "Anti Corrosion Department",
    stockFilter,
    categoryFilter: categoryFilter === "All" ? "All Categories" : categoryFilter,
    storeType
  };

  if (!isOpen) return null;

  const handleExportPdf = async () => {
    try {
      await downloadPaintPdfReport(filteredPaintItems, reportOptions);
      setExportStatusMsg("PDF report downloaded.");
      setTimeout(() => setExportStatusMsg(""), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setExportStatusMsg(`PDF export error: ${msg}`);
    }
  };

  const handleExportWord = async () => {
    if (isExportingWord) return;
    setIsExportingWord(true);
    try {
      await downloadPaintWordReport(filteredPaintItems, reportOptions);
      setExportStatusMsg("Word (.docx) report downloaded.");
      setTimeout(() => setExportStatusMsg(""), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setExportStatusMsg(`Word export error: ${msg}`);
    } finally {
      setIsExportingWord(false);
    }
  };

  const handleExportCsv = () => {
    try {
      downloadPaintCsvReport(filteredPaintItems, reportOptions);
      setExportStatusMsg("CSV spreadsheet downloaded.");
      setTimeout(() => setExportStatusMsg(""), 4000);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setExportStatusMsg(`CSV export error: ${msg}`);
    }
  };

  const reportRefId = `${isWarehouse ? "WHP" : isOrdered ? "ORD" : "PNT"}-RPT-${reportDate.replace(/-/g, "")}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm">
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #printable-paint-report,
          #printable-paint-report * {
            visibility: visible !important;
          }
          #printable-paint-report {
            position: fixed !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 12mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            box-shadow: none !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="fixed inset-0 no-print" onClick={onClose} />

      <div className="relative w-full max-w-6xl bg-[#11100f] border border-gray-800 rounded-2xl shadow-2xl z-10 flex flex-col max-h-[92vh] overflow-hidden">
        {/* Modal Top Toolbar */}
        <div className="p-5 border-b border-gray-800 bg-[#171513] flex flex-col gap-4 shrink-0 no-print">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-center justify-center text-amber-400 shrink-0">
                <FileText size={20} />
              </div>
              <div>
                <h2 className="text-lg font-black text-white tracking-tight">
                  {isWarehouse
                    ? "Current Warehouse Paint Stock Data Report"
                    : isOrdered
                    ? "Current Ordered Paint Stock Data Report"
                    : "Current Paint Store Data Report"}
                </h2>
                <p className="text-xs text-gray-400">
                  {isWarehouse
                    ? "Live formatted Warehouse Paint Stock ledger with PDF, Word, CSV, and Print output"
                    : isOrdered
                    ? "Live formatted Ordered Paint Stock ledger with PDF, Word, CSV, and Print output"
                    : "Live formatted Paint Store ledger with PDF, Word, CSV, and Print output"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportPdf}
                className="px-3.5 py-2 bg-[#002B49] hover:bg-[#003a63] text-white text-xs font-bold rounded-lg transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download size={14} />
                <span>Export PDF</span>
              </button>

              <button
                type="button"
                onClick={handleExportWord}
                disabled={isExportingWord}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-900/40 text-white text-xs font-bold rounded-lg transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText size={14} />
                <span>{isExportingWord ? "Generating..." : "Export Word"}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2 bg-[#23201d] hover:bg-[#2f2b27] text-amber-400 border border-gray-700 text-xs font-bold rounded-lg transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet size={14} />
                <span>Export CSV</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-[#f59e0b] hover:bg-[#d97706] text-black text-xs font-bold rounded-lg transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer size={14} />
                <span>Print / Save PDF</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-lg border border-gray-800 transition-all cursor-pointer"
                title="Close Report"
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {/* Report Controls & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 pt-1">
            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 block">Stock Status</label>
              <select
                value={stockFilter}
                onChange={(e) => setStockFilter(e.target.value as "All" | "InStock" | "Low" | "Out")}
                className="w-full bg-[#11100f] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500/60"
              >
                <option value="All">All Stock Levels</option>
                <option value="InStock">In Stock Only</option>
                <option value="Low">Low Stock Only</option>
                <option value="Out">Out of Stock Only</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 block">Paint Category</label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-full bg-[#11100f] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500/60"
              >
                <option value="All">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 block">Prepared By</label>
              <input
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                className="w-full bg-[#11100f] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500/60"
                placeholder="Officer Name"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 block">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full bg-[#11100f] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500/60"
                placeholder="Department Name"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-semibold text-gray-400 block">Report Date</label>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="w-full bg-[#11100f] border border-gray-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-500/60"
              />
            </div>
          </div>

          {exportStatusMsg && (
            <div className="text-xs font-medium text-emerald-400 bg-emerald-950/30 border border-emerald-500/30 rounded-lg px-3 py-2">
              {exportStatusMsg}
            </div>
          )}
        </div>

        {/* Scrollable White Official Sheet Preview */}
        <div className="flex-1 overflow-y-auto bg-[#1b1917] p-4 md:p-8">
          <div
            id="printable-paint-report"
            className="mx-auto max-w-[1000px] bg-white text-black rounded-lg shadow-xl p-6 md:p-10 font-sans select-text"
          >
            {/* Corporate Identity Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b-2 border-[#002B49]">
              <div className="flex items-center">
                <img
                  src="/assets/aistudio/image_5c4548ed.png"
                  alt="Comprehensive MD Anti Corrosion"
                  className="h-12 sm:h-14 w-auto object-contain object-left"
                />
              </div>

              <div className="flex items-center sm:justify-end">
                <img
                  src="/assets/aistudio/image_1d531646.png"
                  alt="SPIC China Power Hub Generation Company (Pvt.) Limited"
                  className="h-10 sm:h-12 w-auto object-contain object-right"
                />
              </div>
            </div>

            {/* Report Title */}
            <div className="text-center my-5">
              <h2 className="text-[18px] font-bold text-black tracking-wide border-b-2 border-black inline-block px-5 pb-0.5 uppercase">
                {isWarehouse
                  ? "Current Warehouse Paint Stock Data Report"
                  : isOrdered
                  ? "Current Ordered Paint Stock Data Report"
                  : "Current Paint Store Data Report"}
              </h2>
              <div className="text-[14px] font-bold text-gray-800 tracking-widest mt-1">
                {isWarehouse
                  ? "仓库油漆当前库存数据报告"
                  : isOrdered
                  ? "已订购油漆当前库存数据报告"
                  : "油漆库当前库存数据报告"}
              </div>
            </div>

            {/* Metadata Grid Table */}
            <table className="w-full border-collapse border-2 border-black text-xs mb-5">
              <tbody>
                <tr className="border-b border-black">
                  <td className="w-1/5 border-r border-black px-3 py-2 bg-gray-100 font-bold">
                    <div>Report Date</div>
                    <div className="text-[10px] text-gray-700">报告日期</div>
                  </td>
                  <td className="w-3/10 border-r border-black px-3 py-2 font-mono font-bold tabular-nums">
                    {reportDate}
                  </td>
                  <td className="w-1/5 border-r border-black px-3 py-2 bg-gray-100 font-bold">
                    <div>Report Ref. ID</div>
                    <div className="text-[10px] text-gray-700">报告编号</div>
                  </td>
                  <td className="w-3/10 px-3 py-2 font-mono font-bold">
                    {reportRefId}
                  </td>
                </tr>
                <tr className="border-b border-black">
                  <td className="border-r border-black px-3 py-2 bg-gray-100 font-bold">
                    <div>Prepared By</div>
                    <div className="text-[10px] text-gray-700">制表人</div>
                  </td>
                  <td className="border-r border-black px-3 py-2 font-semibold">
                    {reportOptions.preparedBy}
                  </td>
                  <td className="border-r border-black px-3 py-2 bg-gray-100 font-bold">
                    <div>Department</div>
                    <div className="text-[10px] text-gray-700">部门</div>
                  </td>
                  <td className="px-3 py-2 font-semibold">
                    {reportOptions.department}
                  </td>
                </tr>
                <tr>
                  <td className="border-r border-black px-3 py-2 bg-gray-100 font-bold">
                    <div>Stock Summary</div>
                    <div className="text-[10px] text-gray-700">库存统计</div>
                  </td>
                  <td className="border-r border-black px-3 py-2 font-mono tabular-nums">
                    Total SKUs: <strong>{reportSummary.totalSkus}</strong> · In Stock:{" "}
                    <strong className="text-emerald-700">{reportSummary.inStock}</strong> · Low:{" "}
                    <strong className="text-amber-700">{reportSummary.lowStock}</strong> · Out:{" "}
                    <strong className="text-red-700">{reportSummary.outOfStock}</strong>
                  </td>
                  <td className="border-r border-black px-3 py-2 bg-gray-100 font-bold">
                    <div>Total Volume</div>
                    <div className="text-[10px] text-gray-700">当前总量</div>
                  </td>
                  <td className="px-3 py-2 font-mono font-bold tabular-nums">
                    {reportSummary.volumes.length > 0
                      ? reportSummary.volumes.map((v) => `${v.total} ${v.unit}`).join(" · ")
                      : "0"}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Current Paint Stock Ledger */}
            <div className="mb-8">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#002B49]">
                  {isWarehouse
                    ? `Current Warehouse Paint Stock Ledger / 仓库油漆当前库存明细 (${filteredPaintItems.length})`
                    : isOrdered
                    ? `Current Ordered Paint Stock Ledger / 已订购油漆库存明细 (${filteredPaintItems.length})`
                    : `Current Paint Store Stock Ledger / 当前油漆库存明细 (${filteredPaintItems.length})`}
                </h3>
                <span className="text-[11px] font-mono text-gray-600">
                  Filter: {reportOptions.categoryFilter} · {stockFilter === "All" ? "All Stock" : stockFilter}
                </span>
              </div>

              <table className="w-full border-collapse border-2 border-black text-xs">
                <thead>
                  <tr className="border-b-2 border-black bg-gray-100 font-bold text-black">
                    <th className="w-12 border-r border-black py-2 px-2 text-center">SR.NO</th>
                    <th className="border-r border-black py-2 px-3 text-left">
                      <div>Paint Product Description</div>
                      <div className="text-[10px] text-gray-700">油漆名称及备注</div>
                    </th>
                    <th className="border-r border-black py-2 px-2 text-left">
                      <div>SKU / Code</div>
                      <div className="text-[10px] text-gray-700">物料编码</div>
                    </th>
                    <th className="border-r border-black py-2 px-2 text-left">
                      <div>Category</div>
                      <div className="text-[10px] text-gray-700">类别</div>
                    </th>
                    <th className="border-r border-black py-2 px-2 text-right">
                      <div>Current Qty</div>
                      <div className="text-[10px] text-gray-700">当前数量</div>
                    </th>
                    <th className="border-r border-black py-2 px-2 text-right">
                      <div>Min Stock</div>
                      <div className="text-[10px] text-gray-700">最低库存</div>
                    </th>
                    <th className="border-r border-black py-2 px-2 text-center">
                      <div>Status</div>
                      <div className="text-[10px] text-gray-700">状态</div>
                    </th>
                    <th className="py-2 px-2 text-left">
                      <div>{hideLocationColumn ? "Supplier" : "Location / Supplier"}</div>
                      <div className="text-[10px] text-gray-700">{hideLocationColumn ? "供应商" : "存放位置 / 供应商"}</div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPaintItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-gray-500 italic">
                        No paint stock items match the selected filter criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredPaintItems.map((item, idx) => {
                      const status = getStockStatusLabel(item);
                      const statusTextClass =
                        status === "Out of Stock"
                          ? "text-red-700 font-bold"
                          : status === "Low Stock"
                          ? "text-amber-700 font-bold"
                          : "text-emerald-700 font-bold";

                      return (
                        <tr key={item.id} className="border-b border-black last:border-b-0">
                          <td className="border-r border-black py-2 px-2 text-center font-mono font-bold tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="border-r border-black py-2 px-3">
                            <div className="font-bold text-black">{item.name}</div>
                            {item.notes && (
                              <div className="text-[10px] text-gray-600 mt-0.5 italic">
                                {item.notes}
                              </div>
                            )}
                          </td>
                          <td className="border-r border-black py-2 px-2 font-mono text-[11px]">
                            {item.sku || "N/A"}
                          </td>
                          <td className="border-r border-black py-2 px-2">
                            {item.category}
                          </td>
                          <td className={`border-r border-black py-2 px-2 text-right font-mono tabular-nums ${statusTextClass}`}>
                            {item.quantity} {item.unit}
                          </td>
                          <td className="border-r border-black py-2 px-2 text-right font-mono text-gray-700 tabular-nums">
                            {item.minStock} {item.unit}
                          </td>
                          <td className={`border-r border-black py-2 px-2 text-center text-[10px] uppercase ${statusTextClass}`}>
                            {status}
                          </td>
                          <td className="py-2 px-2">
                            {hideLocationColumn ? (
                              <div className="font-medium text-black">{item.supplier || "N/A"}</div>
                            ) : (
                              <>
                                <div className="font-medium text-black">{item.location || "Unspecified"}</div>
                                <div className="text-[10px] text-gray-600">{item.supplier || "N/A"}</div>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Sign-off Footer */}
            <div className="grid grid-cols-3 gap-6 pt-8 text-center text-xs text-black">
              <div>
                <div className="border-b border-black mx-auto w-4/5 h-6" />
                <p className="mt-1.5 font-bold">Prepared By / 制表人</p>
              </div>
              <div>
                <div className="border-b border-black mx-auto w-4/5 h-6" />
                <p className="mt-1.5 font-bold">Store Keeper / 库管员</p>
              </div>
              <div>
                <div className="border-b border-black mx-auto w-4/5 h-6" />
                <p className="mt-1.5 font-bold">Site Engineer / 审批人</p>
              </div>
            </div>

            <div className="text-[10px] text-gray-500 mt-10 pt-3 border-t border-gray-200 flex flex-wrap justify-between items-center gap-2 font-mono">
              <span>REPORT REF: {reportRefId}</span>
              <span>
                © CHINA POWER HUB GENERATION COMPANY — {isWarehouse ? "WAREHOUSE PAINT STOCK DATA REPORT" : isOrdered ? "ORDERED PAINT STOCK DATA REPORT" : "PAINT STORE DATA REPORT"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
