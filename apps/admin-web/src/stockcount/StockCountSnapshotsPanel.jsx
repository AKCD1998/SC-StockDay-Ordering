import { useEffect, useState } from "react";
import { apiFetch } from "../lib/apiClient.js";
import "./stock-count-intake.css";

const endpoint = "/api/admin/stock-count-snapshots";
const thaiTime = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok", dateStyle: "medium", timeStyle: "medium",
});
const numbers = new Intl.NumberFormat("th-TH");
const reviewLabels = {
  product: "ข้อมูลสินค้า", quantity: "ยอดระบบ", category: "หมวดหลัก",
};
const pageSize = 30;

export function createStockCountSnapshotWorkbook(snapshot, utils) {
  const workbook = utils.book_new();
  const nameOrder = new Intl.Collator("th", { numeric: true });
  const headers = ["รหัสสต๊อก", "รหัสสินค้า", "บาร์โค้ด", "ชื่อสินค้า", "หน่วย", "ยอดระบบ", "หมวดหลัก", "ประเภท"];
  const sortedRows = [...snapshot.rows].sort((a, b) => (
    nameOrder.compare(a.name ?? "", b.name ?? "") || nameOrder.compare(a.stockCode, b.stockCode)
  ));
  const cells = row => [
    row.stockCode, row.productCode ?? "", row.barcode ?? "", row.name ?? "",
    row.unit ?? "", row.quantity ?? "", row.category ?? "", row.subtype ?? "",
  ];
  const addSheet = (name, data) => {
    const sheet = utils.aoa_to_sheet(data);
    sheet["!cols"] = [16, 16, 19, 52, 12, 16, 16, 20, 30].map(wch => ({ wch }));
    utils.book_append_sheet(workbook, sheet, name);
  };
  for (const category of ["สามัญ", "ปกติ", "เภสัช"]) {
    addSheet(category, [headers, ...sortedRows.filter(row => (
      row.category === category && row.reviewReasons.length === 0
    )).map(cells)]);
  }
  addSheet("รอตรวจ", [[...headers, "เหตุที่รอตรวจ"], ...sortedRows.filter(row => row.reviewReasons.length).map(row => (
    [...cells(row), row.reviewReasons.map(reason => reviewLabels[reason] ?? reason).join(", ")]
  ))]);
  utils.book_append_sheet(workbook, utils.aoa_to_sheet([
    ["สาขา", snapshot.branch_code], ["คลัง", snapshot.warehouse_code],
    ["งวด", snapshot.count_month], ["รอบซิงก์", snapshot.sync_run_id],
    ["เวลาอ่านยอด (ไทย)", thaiTime.format(new Date(snapshot.captured_at))],
    ["ตัดยอดศูนย์", snapshot.summary.excludedZeroCount],
  ]), "ที่มา");
  return workbook;
}

async function getData(path, signal) {
  const response = await apiFetch(path, { signal });
  if (!response.ok) throw new Error("อ่านข้อมูลใบนับสต๊อกไม่ได้");
  return response.json();
}

export default function StockCountSnapshotsPanel() {
  const [list, setList] = useState(null);
  const [listError, setListError] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [runId, setRunId] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailError, setDetailError] = useState(false);
  const [exportError, setExportError] = useState(false);
  const [reviewOnly, setReviewOnly] = useState(false);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getData(endpoint, controller.signal).then(({ snapshots }) => {
      if (!controller.signal.aborted) setList(snapshots);
    }).catch(() => {
      if (!controller.signal.aborted) setListError(true);
    });
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!runId) return;
    const controller = new AbortController();
    getData(endpoint + "/" + runId, controller.signal).then(snapshot => {
      if (!controller.signal.aborted) setDetail(snapshot);
    }).catch(() => {
      if (!controller.signal.aborted) setDetailError(true);
    });
    return () => controller.abort();
  }, [runId, refresh]);

  function selectRun(value) {
    if (value === runId) return;
    setDetail(null);
    setDetailError(false);
    setExportError(false);
    setPage(0);
    setRunId(value);
  }

  async function downloadSnapshot() {
    setExportError(false);
    try {
      const { utils, writeFileXLSX } = await import("xlsx");
      const workbook = createStockCountSnapshotWorkbook(detail, utils);
      writeFileXLSX(workbook, `005-001-stockcount-${detail.count_month}-run-${detail.sync_run_id}.xlsx`);
    } catch {
      setExportError(true);
    }
  }

  const rows = detail?.rows.filter(row => !reviewOnly || row.reviewReasons.length) ?? [];
  const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));

  return (
    <section className="panel stock-count-intake" aria-labelledby="stock-count-snapshot-title">
      <div className="panel-header">
        <div>
          <h2 id="stock-count-snapshot-title">รับข้อมูลเพื่อออกใบนับสต๊อก</h2>
          <p>สาขา 005 · คลัง 001 Retail</p>
        </div>
        <button type="button" className="secondary-button" onClick={() => {
          setListError(false);
          setDetailError(false);
          setDetail(null);
          setRefresh(value => value + 1);
        }}>รีเฟรชรอบที่รับ</button>
      </div>
      {listError ? <p className="notice error" role="alert">อ่านรอบที่รับไม่ได้ กรุณารีเฟรชอีกครั้ง</p> : (
        list === null ? <p role="status">กำลังโหลดรอบที่รับ…</p> :
        list.length === 0 ? <p className="empty-state">ยังไม่มีชุดยอดจาก POS1 สำหรับคลังนี้</p> :
        <div className="table-wrap">
          <table aria-label="รอบรับข้อมูลใบนับสต๊อก">
            <thead><tr>
              <th>รอบซิงก์</th><th>งวด</th><th>เวลาอ่านยอด</th><th>เข้าใบนับ</th><th>ตัดยอดศูนย์</th><th>สถานะ</th>
            </tr></thead>
            <tbody>{list.map(snapshot => (
              <tr key={snapshot.sync_run_id}>
                <td><button className="secondary-button" type="button" aria-pressed={runId === snapshot.sync_run_id}
                  onClick={() => selectRun(snapshot.sync_run_id)}>{snapshot.sync_run_id}</button></td>
                <td>{snapshot.count_month}</td>
                <td>{thaiTime.format(new Date(snapshot.captured_at))}</td>
                <td>{numbers.format(snapshot.summary.includedCount - snapshot.summary.reviewCount)}</td>
                <td>{numbers.format(snapshot.summary.excludedZeroCount)}</td>
                <td>{snapshot.summary.reviewCount ? "รอตรวจข้อมูล" : "รับยอดครบ"}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {runId && !detail && !detailError && <p role="status">กำลังเปิดข้อมูลรอบ {runId}…</p>}
      {detailError && <p className="notice error" role="alert">เปิดข้อมูลรอบ {runId} ไม่สำเร็จ</p>}
      {detail && (
        <>
          <div className="stock-count-table-heading">
            <h3>รายการรอบ {runId}</h3>
            <button type="button" className="secondary-button" onClick={downloadSnapshot}>ดาวน์โหลด Excel ตั้งต้น</button>
            <label><input type="checkbox" checked={reviewOnly} onChange={event => {
              setReviewOnly(event.target.checked);
              setPage(0);
            }} /> แสดงเฉพาะแถวรอตรวจ</label>
          </div>
          {exportError && <p className="notice error" role="alert">สร้าง Excel ตั้งต้นไม่สำเร็จ กรุณาลองอีกครั้ง</p>}
          <p>{Object.entries(detail.summary.categories).map(([name, count]) =>
            name + " " + numbers.format(count)).join(" · ")} · ติดลบ {numbers.format(detail.summary.negativeCount)} · รอตรวจ {numbers.format(detail.summary.reviewCount)}</p>
          {rows.length ? (
            <div className="table-wrap">
              <table aria-label="รายการสินค้าจากยอดที่รับ">
                <thead><tr><th>รหัสสินค้า</th><th>บาร์โค้ด</th><th>สินค้า</th><th>หน่วย</th><th>ยอดระบบ</th><th>หมวด / ประเภท</th><th>รอตรวจ</th></tr></thead>
                <tbody>{rows.slice(page * pageSize, (page + 1) * pageSize).map(row => (
                  <tr key={row.stockCode}>
                    <td>{row.productCode || row.stockCode}</td>
                    <td>{row.barcode || "–"}</td>
                    <td>{row.name || "–"}</td>
                    <td>{row.unit || "–"}</td>
                    <td>{row.quantity ?? "–"}</td>
                    <td>{[row.category, row.subtype].filter(Boolean).join(" / ") || "–"}</td>
                    <td>{row.reviewReasons.map(reason => reviewLabels[reason]).join(", ") || "–"}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          ) : <p className="empty-state">{reviewOnly ? "ไม่มีแถวรอตรวจ" : "ไม่มีรายการเข้าเกณฑ์ใบนับ"}</p>}
          {pageCount > 1 && <nav className="stock-count-pagination" aria-label="เปลี่ยนหน้ารายการ">
            <button type="button" className="secondary-button" disabled={page === 0} onClick={() => setPage(value => value - 1)}>ก่อนหน้า</button>
            <span>หน้า {page + 1} / {pageCount}</span>
            <button type="button" className="secondary-button" disabled={page + 1 === pageCount} onClick={() => setPage(value => value + 1)}>ถัดไป</button>
          </nav>}
        </>
      )}
    </section>
  );
}
