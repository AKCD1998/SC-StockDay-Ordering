import { unzipSync } from "fflate";

const SHEET_NAME = "ใบนับ ธ.ค. 2569";
const COMPANY = "บริษัท เอสซีกรุ๊ป (1989) จำกัด";
const HEADERS = {
  A: "ลำดับ",
  B: "รหัส",
  D: "BARCODE",
  E: "หน่วย",
  F: "จำนวน",
  H: "รวมนับช่องนี้",
  I: "นับ1",
  J: "นับ2",
  K: "นับ3",
};
const SHEET_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PARTS_ROOT = "http://schemas.openxmlformats.org/package/2006/relationships";
const WORKSHEET_PART = /^xl\/worksheets\/[\w.-]+\.xml$/;
const REFERENCE = /^([A-Z]+)([1-9][0-9]*)$/;
const TEXT_COLUMNS = [["B", "รหัสสินค้า", 20], ["D", "บาร์โค้ด", 25], ["E", "หน่วย", 50]];
const BLANK = { type: "blank", value: "" };
const MIB = 1024 * 1024;

class WorkbookError extends Error {}

function decodePart(parts, name, root, namespace = SHEET_NS) {
  if (!parts[name]) throw new WorkbookError("ส่วนประกอบของไฟล์ Excel ไม่ครบ");
  const xml = new TextDecoder("utf-8", { fatal: true }).decode(parts[name]);
  if (/<!DOCTYPE/i.test(xml)) throw new WorkbookError("ไฟล์ Excel มีโครงสร้าง XML ที่ไม่รองรับ");
  const document = new DOMParser().parseFromString(xml, "application/xml");
  if (document.documentElement.localName !== root || document.documentElement.namespaceURI !== namespace ||
      document.getElementsByTagName("parsererror").length) {
    throw new WorkbookError("ไฟล์ Excel มีโครงสร้าง XML ไม่ถูกต้อง");
  }
  return document;
}

function child(element, name) {
  return Array.from(element.children).find((part) => part.localName === name && part.namespaceURI === SHEET_NS);
}

function readRichText(element) {
  if (!element) return "";
  return Array.from(element.children, (part) => {
    if (part.namespaceURI !== SHEET_NS) return "";
    if (part.localName === "t") return part.textContent;
    return part.localName === "r" ? child(part, "t")?.textContent : "";
  }).join("");
}

function readCell(element, strings) {
  const value = child(element, "v")?.textContent;
  if (child(element, "f")) return { type: "formula", value: value ?? "" };
  const kind = element.getAttribute("t") ?? "n";
  if (kind === "inlineStr") return { type: "text", value: readRichText(child(element, "is")) };
  if (value == null) return BLANK;
  if (kind === "s") {
    if (!/^\d+$/.test(value) || strings[Number(value)] === undefined) {
      throw new WorkbookError("ตัวอ้างอิงข้อความในไฟล์ Excel ไม่ถูกต้อง");
    }
    return { type: "text", value: strings[Number(value)] };
  }
  return { type: { n: "number", str: "text" }[kind] ?? "unsupported", value };
}

function readSheet(bytes) {
  const names = new Set();
  let totalSize = 0;
  const parts = unzipSync(bytes, {
    filter({ name, originalSize }) {
      totalSize += originalSize;
      if (names.has(name) || names.size >= 2048 || totalSize > 64 * MIB) {
        throw new WorkbookError("ไฟล์ Excel ซ้ำหรือมีขนาดเมื่อแตกไฟล์เกินที่รองรับ");
      }
      names.add(name);
      return WORKSHEET_PART.test(name) || [
        "xl/workbook.xml", "xl/_rels/workbook.xml.rels", "xl/sharedStrings.xml",
      ].includes(name);
    },
  });
  const book = decodePart(parts, "xl/workbook.xml", "workbook");
  const sheets = Array.from(book.getElementsByTagNameNS(SHEET_NS, "sheet"))
    .filter((sheet) => sheet.getAttribute("name") === SHEET_NAME);
  if (sheets.length !== 1) throw new WorkbookError(`ต้องพบชีต “${SHEET_NAME}” หนึ่งชีต`);

  const sheetId = sheets[0].getAttributeNS(REL_NS, "id");
  const rels = decodePart(parts, "xl/_rels/workbook.xml.rels", "Relationships", PARTS_ROOT);
  const links = Array.from(rels.getElementsByTagNameNS(PARTS_ROOT, "Relationship"))
    .filter((link) => link.getAttribute("Id") === sheetId &&
      link.getAttribute("Type")?.endsWith("/worksheet") && link.getAttribute("TargetMode") !== "External");
  const target = links.length === 1 ? links[0].getAttribute("Target") : null;
  const path = target?.startsWith("/") ? target.slice(1) : `xl/${target ?? ""}`;
  if (!WORKSHEET_PART.test(path)) throw new WorkbookError("ตัวอ้างอิงชีตในไฟล์ Excel ไม่ถูกต้อง");

  const strings = parts["xl/sharedStrings.xml"]
    ? Array.from(decodePart(parts, "xl/sharedStrings.xml", "sst").getElementsByTagNameNS(SHEET_NS, "si"), readRichText)
    : [];
  const sheetData = child(decodePart(parts, path, "worksheet").documentElement, "sheetData");
  if (!sheetData) throw new WorkbookError("ไม่พบตารางในชีตใบนับ");

  const rows = new Map();
  for (const row of sheetData.getElementsByTagNameNS(SHEET_NS, "row")) {
    const number = Number(row.getAttribute("r"));
    if (!Number.isInteger(number) || number < 1 || number > 1048576 || rows.has(number)) {
      throw new WorkbookError("เลขแถว Excel ผิดหรือซ้ำ");
    }
    const cells = new Map();
    for (const element of row.getElementsByTagNameNS(SHEET_NS, "c")) {
      const address = REFERENCE.exec(element.getAttribute("r") ?? "");
      if (!address || Number(address[2]) !== number || cells.has(address[1])) {
        throw new WorkbookError(`ตำแหน่งเซลล์ไม่ตรงหรือซ้ำในแถว ${number}`);
      }
      cells.set(address[1], readCell(element, strings));
    }
    rows.set(number, cells);
  }
  return rows;
}

function cellAt(row, column) {
  return row?.get(column) ?? BLANK;
}

function countFromCell(cell, reasons) {
  const value = cell.value;
  if (cell.type === "blank" || (cell.type === "text" && !value.trim())) {
    reasons.push("H ยังว่าง");
    return null;
  }
  if (cell.type === "text" && /^[-–—]$/.test(value.trim())) {
    reasons.push("H เป็นขีด");
    return null;
  }
  if (cell.type === "formula") {
    reasons.push("H มีสูตร ต้องยืนยันและใช้ค่าตัวเลขคงที่");
    return null;
  }
  const match = cell.type === "number" && /^([+-]?)(\d+)(?:\.(\d*))?(?:e([+-]?\d+))?$/i.exec(value);
  if (!match || value.length > 40) {
    reasons.push("H ต้องเป็นตัวเลข Excel");
    return null;
  }
  const [, sign, integer, fraction = "", exponent = "0"] = match;
  if (Math.abs(Number(exponent) - fraction.length) > 24 || Math.abs(Number(exponent)) > 24) {
    reasons.push("ยอด H อยู่นอกช่วงที่รองรับ");
    return null;
  }
  const digits = integer + fraction;
  const point = integer.length + Number(exponent);
  const whole = (point <= 0 ? "" : digits.slice(0, point).padEnd(point, "0")).replace(/^0+/, "") || "0";
  const decimal = ("0".repeat(Math.max(0, -point)) + digits.slice(Math.max(0, point))).replace(/0+$/, "");
  if ((sign === "-" && (whole !== "0" || decimal)) || whole.length > 14 || decimal.length > 6) {
    reasons.push("ยอด H ต้องไม่ติดลบและมีทศนิยมไม่เกิน 6 ตำแหน่ง");
    return null;
  }
  return decimal ? `${whole}.${decimal}` : whole;
}

function interpretRows(rows) {
  const title = cellAt(rows.get(1), "A");
  const [company, destination, category, period, extra] = title.value.split("|").map((part) => part.trim());
  if (title.type !== "text" || company !== COMPANY || !/^สาขา\s+005\s+คลัง\s+001\s+Retail$/.test(destination ?? "") ||
      !["สามัญ", "ปกติ", "เภสัช"].includes(category) || period !== "ธันวาคม 2569" || extra !== undefined) {
    throw new WorkbookError("หัวใบนับต้องเป็นบริษัทเอสซีกรุ๊ป สาขา 005 คลัง 001 Retail รอบธันวาคม 2569");
  }
  for (const [column, caption] of Object.entries(HEADERS)) {
    const header = cellAt(rows.get(2), column);
    if (header.type !== "text" || header.value !== caption) {
      throw new WorkbookError(`หัวคอลัมน์ ${column} ต้องเป็น “${caption}”`);
    }
  }

  const records = [];
  const skuCounts = new Map();
  const barcodeCounts = new Map();
  for (const [row, cells] of rows) {
    if (row < 3 || (cellAt(cells, "A").type !== "number" &&
        !["B", "D", "E", "H"].some((column) => cellAt(cells, column).type !== "blank"))) continue;

    const reasons = [];
    const [sku, barcode, unit] = TEXT_COLUMNS.map(([column, label, limit]) => {
      const entry = cellAt(cells, column);
      if (entry.type !== "text" || !entry.value || entry.value.trim() !== entry.value ||
          entry.value.length > limit || /[\x00-\x1f]/.test(entry.value) ||
          (column !== "E" && /[^\x20-\x7e]/.test(entry.value))) {
        reasons.push(`${label} (${column}) ต้องเป็นข้อความที่ระบุชัดเจน`);
      }
      return entry.value;
    });
    const quantity = countFromCell(cellAt(cells, "H"), reasons);
    if (sku) skuCounts.set(sku.toUpperCase(), (skuCounts.get(sku.toUpperCase()) ?? 0) + 1);
    if (barcode) barcodeCounts.set(barcode.toUpperCase(), (barcodeCounts.get(barcode.toUpperCase()) ?? 0) + 1);
    records.push({ row, sku, barcode, unit, quantity, reasons });
  }
  if (!records.length) throw new WorkbookError("ไม่พบแถวสินค้าในไฟล์");
  for (const record of records) {
    if (skuCounts.get(record.sku.toUpperCase()) > 1) record.reasons.push("รหัสสินค้าซ้ำในไฟล์");
    if (barcodeCounts.get(record.barcode.toUpperCase()) > 1) record.reasons.push("บาร์โค้ดซ้ำในไฟล์");
  }

  records.sort((a, b) => a.row - b.row);
  const valid = records.filter(({ reasons }) => !reasons.length);
  return {
    branch: "005",
    warehouse: "001 Retail",
    period,
    category,
    records,
    validCount: valid.length,
    heldCount: records.length - valid.length,
    zeroCount: valid.filter(({ quantity }) => quantity === "0").length,
  };
}

export async function readStockCountWorkbook(file) {
  if (!/\.xlsx$/i.test(file.name) || file.size === 0 || file.size > 16 * MIB) {
    throw new WorkbookError("เลือกไฟล์ .xlsx ขนาดไม่เกิน 16 MiB");
  }
  try {
    return interpretRows(readSheet(new Uint8Array(await file.arrayBuffer())));
  } catch (error) {
    if (error instanceof WorkbookError) throw error;
    throw new WorkbookError("อ่านไฟล์ Excel ไม่สำเร็จ กรุณาเปิดตรวจแล้วบันทึกเป็น .xlsx อีกครั้ง");
  }
}
