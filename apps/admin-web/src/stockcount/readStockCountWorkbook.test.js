import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { readStockCountWorkbook } from "./readStockCountWorkbook.js";

const sheetNs = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const relNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const packageNs = "http://schemas.openxmlformats.org/package/2006/relationships";
const textCell = (address, value) => `<c r="${address}" t="inlineStr"><is><t>${value}</t></is></c>`;
const numberCell = (address, value) => `<c r="${address}"><v>${value}</v></c>`;

function workbook(branch) {
  const title = `บริษัท เอสซีกรุ๊ป (1989) จำกัด  |  สาขา ${branch}  คลัง 001 Retail  |  เภสัช  |  ธันวาคม 2569`;
  const headers = { A: "ลำดับ", B: "รหัส", D: "BARCODE", E: "หน่วย", F: "จำนวน", H: "รวมนับช่องนี้", I: "นับ1", J: "นับ2", K: "นับ3" };
  const rows = [
    `<row r="1">${textCell("A1", title)}</row>`,
    `<row r="2">${Object.entries(headers).map(([key, value]) => textCell(key + 2, value)).join("")}</row>`,
  ];
  const counts = [numberCell("H3", 0), numberCell("H4", "2.5e0"), textCell("H5", "-"), "",
    '<c r="H7"><f>1+2</f><v>3</v></c>', numberCell("H8", 1), numberCell("H9", 2)];
  for (const [index, count] of counts.entries()) {
    const row = index + 3;
    const sku = index >= 5 ? "TEST-DUP" : `TEST-${index}`;
    rows.push(`<row r="${row}">${numberCell(`A${row}`, row - 2)}${textCell(`B${row}`, sku)}${textCell(`D${row}`, `00000000000${row}`)}${textCell(`E${row}`, "กล่อง")}${count}${numberCell(`L${row}`, 999)}</row>`);
  }
  const bytes = zipSync({
    "xl/workbook.xml": strToU8(`<workbook xmlns="${sheetNs}" xmlns:r="${relNs}"><sheets><sheet name="ใบนับ ธ.ค. 2569" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": strToU8(`<Relationships xmlns="${packageNs}"><Relationship Id="rId1" Type="${relNs}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${sheetNs}"><sheetData>${rows.join("")}</sheetData></worksheet>`),
  });
  return { name: "ผลนับ.xlsx", size: bytes.length, arrayBuffer: async () => bytes.buffer };
}

describe("005 stock count workbook", () => {
  it("preserves zero counts and leading barcodes and holds ambiguous rows", async () => {
    const result = await readStockCountWorkbook(workbook("005"));
    expect(result).toMatchObject({ branch: "005", category: "เภสัช", validCount: 2, heldCount: 5, zeroCount: 1 });
    expect(result.records[0]).toMatchObject({ row: 3, barcode: "000000000003", quantity: "0" });
    expect(result.records[1].quantity).toBe("2.5");
    expect(result.records.slice(2).map((record) => record.reasons[0])).toEqual([
      "H เป็นขีด",
      "H ยังว่าง",
      "H มีสูตร ต้องยืนยันและใช้ค่าตัวเลขคงที่",
      "รหัสสินค้าซ้ำในไฟล์",
      "รหัสสินค้าซ้ำในไฟล์",
    ]);
  });

  it("checks the branch in the workbook instead of relying on its filename", async () => {
    await expect(readStockCountWorkbook(workbook("004"))).rejects.toThrow(/สาขา 005/);
  });
});
