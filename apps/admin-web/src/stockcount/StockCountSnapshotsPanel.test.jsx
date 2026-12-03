import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { apiFetch } from "../lib/apiClient.js";
import { getNavigationGroups, buildAdminViewHash } from "../adminNavigation.js";
import StockCountSnapshotsPanel, { createStockCountSnapshotWorkbook } from "./StockCountSnapshotsPanel.jsx";
import { read, utils, write } from "xlsx";

vi.mock("../lib/apiClient.js", () => ({ apiFetch: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

it("lists the new intake under product data only for admins and keeps the existing stock view", () => {
  const items = admin => getNavigationGroups(admin).find(group => group.id === "product-data").items;
  expect(items(true)).toContainEqual(expect.objectContaining({
    label: "รับข้อมูลเพื่อออกใบนับสต๊อก", view: "stock-count-snapshots",
  }));
  expect(items(false).some(item => item.view === "stock-count-snapshots")).toBe(false);
  expect(buildAdminViewHash("stock-count-snapshots")).toBe("#/stock-count-snapshots");
  expect(buildAdminViewHash("branch-stock")).toBe("#/branch-stock");
});

it("opens a warehouse run and shows the negative balance and unresolved item", async () => {
  const snapshot = {
    sync_run_id: "2561", count_month: "2026-12", captured_at: "2026-12-03T07:08:00Z",
    summary: { includedCount: 2, excludedZeroCount: 1, reviewCount: 1, negativeCount: 1, categories: { สามัญ: 1, ปกติ: 0, เภสัช: 0 } },
  };
  apiFetch.mockResolvedValueOnce({ ok: true, json: async () => ({ snapshots: [snapshot] }) });
  apiFetch.mockResolvedValueOnce({ ok: true, json: async () => ({
    ...snapshot, rows: [
      { stockCode: "P1", productCode: "P1", barcode: "000003", unit: "ขวด", name: "สินค้าตัวอย่าง", quantity: "-2.5", category: "สามัญ", subtype: "ทดสอบ", reviewReasons: [] },
      { stockCode: "P2", quantity: null, reviewReasons: ["quantity"] },
    ],
  }) });
  render(<StockCountSnapshotsPanel />);
  fireEvent.click(await screen.findByRole("button", { name: "2561" }));
  const details = await screen.findByRole("table", { name: "รายการสินค้าจากยอดที่รับ" });
  expect(screen.getByRole("button", { name: "ดาวน์โหลด Excel ตั้งต้น" })).toBeEnabled();
  expect(within(details).getByText("-2.5")).toBeInTheDocument();
  expect(within(details).getByText("000003")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("checkbox", { name: "แสดงเฉพาะแถวรอตรวจ" }));
  expect(within(details).queryByText("-2.5")).not.toBeInTheDocument();
  expect(within(details).getByText("P2")).toBeInTheDocument();
  expect(apiFetch).toHaveBeenLastCalledWith("/api/admin/stock-count-snapshots/2561", expect.anything());
});

it("exports a known main category with a blank subtype, preserving leading zeros and retained exceptions", () => {
  const snapshot = {
    branch_code: "005", warehouse_code: "001", sync_run_id: "2561", count_month: "2026-12",
    captured_at: "2026-12-03T07:08:00Z", summary: { excludedZeroCount: 1 },
    rows: [
      { stockCode: "P1", productCode: "P1", barcode: "000003", name: "สินค้า", unit: "ขวด", quantity: "-2.5", category: "สามัญ", subtype: null, reviewReasons: [] },
      { stockCode: "P2", quantity: "5", reviewReasons: ["category"] },
    ],
  };
  const result = read(write(createStockCountSnapshotWorkbook(snapshot, utils), { bookType: "xlsx", type: "array" }));
  expect(result.SheetNames).toEqual(["สามัญ", "ปกติ", "เภสัช", "รอตรวจ", "ที่มา"]);
  expect(result.Sheets["สามัญ"].C2).toMatchObject({ t: "s", v: "000003" });
  expect(result.Sheets["สามัญ"].F2.v).toBe("-2.5");
  expect(result.Sheets["สามัญ"].H2?.v ?? "").toBe("");
  expect(result.Sheets["รอตรวจ"].F2.v).toBe("5");
  expect(result.Sheets["รอตรวจ"].I2.v).toBe("หมวดหลัก");
});
