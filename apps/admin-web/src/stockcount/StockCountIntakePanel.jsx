import { useRef, useState } from "react";
import { readStockCountWorkbook } from "./readStockCountWorkbook.js";
import "./stock-count-intake.css";

const PAGE_SIZE = 30;
const numberFormatter = new Intl.NumberFormat("th-TH");

export default function StockCountIntakePanel() {
  const fileInput = useRef(null);
  const selection = useRef(0);
  const [status, setStatus] = useState({ type: "idle" });
  const [heldOnly, setHeldOnly] = useState(false);
  const [page, setPage] = useState(0);

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    event.target.value = "";
    const attempt = ++selection.current;
    setStatus({ type: "reading", fileName: file.name });
    setPage(0);
    try {
      const result = await readStockCountWorkbook(file);
      if (selection.current !== attempt) return;
      setHeldOnly(result.heldCount > 0);
      setStatus({ type: "ready", fileName: file.name, result });
    } catch (error) {
      if (selection.current === attempt) setStatus({ type: "error", message: error.message });
    }
  }

  const result = status.result;
  const visibleRows = result?.records.filter((row) => !heldOnly || row.reasons.length) ?? [];
  const pageCount = Math.max(1, Math.ceil(visibleRows.length / PAGE_SIZE));

  return (
    <section className="panel stock-count-intake" aria-labelledby="stock-count-intake-title">
      <div className="panel-header">
        <div>
          <h2 id="stock-count-intake-title">รับ Excel ผลนับสต๊อก</h2>
          <p>สาขา 005 · คลัง 001 Retail · ธันวาคม 2569</p>
        </div>
      </div>
      <div className="stock-count-file">
        <button type="button" className="primary-button" onClick={() => fileInput.current?.click()}>
          {result ? "เปลี่ยนไฟล์ Excel" : "เลือก Excel ที่ตรวจแล้ว"}
        </button>
        <input id="stock-count-excel" ref={fileInput} type="file" accept=".xlsx" hidden onChange={handleFileChange} />
        <p>รองรับ .xlsx และอ่านยอดนับจากคอลัมน์ H ในเบราว์เซอร์นี้</p>
      </div>

      {status.type === "reading" && <p role="status">กำลังตรวจ {status.fileName}…</p>}
      {status.type === "error" && <p className="notice error" role="alert">{status.message}</p>}

      {result && (
        <>
          <div className="stock-count-result" role="status">
            <strong>{status.fileName}</strong>
            <span>หมวด {result.category}</span>
          </div>
          <dl className="stock-count-summary">
            <div><dt>แถวในไฟล์</dt><dd>{numberFormatter.format(result.records.length)}</dd></div>
            <div><dt>ผ่านตรวจไฟล์</dt><dd>{numberFormatter.format(result.validCount)}</dd></div>
            <div><dt>ยอดนับเป็นศูนย์</dt><dd>{numberFormatter.format(result.zeroCount)}</dd></div>
            <div><dt>พักตรวจ</dt><dd>{numberFormatter.format(result.heldCount)}</dd></div>
          </dl>
          <div className="stock-count-table-heading">
            <h3>รายการในไฟล์</h3>
            <label>
              <input type="checkbox" checked={heldOnly} onChange={(event) => {
                setHeldOnly(event.target.checked);
                setPage(0);
              }} />
              แสดงเฉพาะแถวพักตรวจ
            </label>
          </div>
          {visibleRows.length ? (
            <div className="table-wrap">
              <table aria-label="ผลตรวจ Excel นับสต๊อก">
                <thead>
                  <tr><th>แถว Excel</th><th>รหัสสินค้า</th><th>บาร์โค้ด</th><th>หน่วย</th><th>ยอดนับ (H)</th><th>ผลตรวจไฟล์</th></tr>
                </thead>
                <tbody>
                  {visibleRows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((row) => (
                    <tr key={row.row}>
                      <td>{row.row}</td>
                      <td>{row.sku || "–"}</td>
                      <td>{row.barcode || "–"}</td>
                      <td>{row.unit || "–"}</td>
                      <td>{row.quantity ?? "–"}</td>
                      <td>{row.reasons.length ? row.reasons.join(" · ") : "ผ่านตรวจไฟล์"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="empty-state">ไม่มีแถวพักตรวจ</p>}
          {pageCount > 1 && (
            <nav className="stock-count-pagination" aria-label="เปลี่ยนหน้ารายการ">
              <button type="button" className="secondary-button" disabled={page === 0}
                onClick={() => setPage(page - 1)}>ก่อนหน้า</button>
              <span>หน้า {page + 1} / {pageCount}</span>
              <button type="button" className="secondary-button" disabled={page === pageCount - 1}
                onClick={() => setPage(page + 1)}>ถัดไป</button>
            </nav>
          )}
        </>
      )}
    </section>
  );
}
