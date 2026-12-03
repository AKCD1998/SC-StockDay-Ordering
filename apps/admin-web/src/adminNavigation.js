export const defaultAdminView = "receipts";
export const stockCostAuditView = "stock-cost-audit";
export const stockCountIntakeView = "stock-count-intake";
export const stockCountSnapshotsView = "stock-count-snapshots";
export const taxonomyView = "product-taxonomy";
export const taxonomyReviewView = "taxonomy-review";
export const adminOnlyViews = [
  stockCostAuditView,
  stockCountIntakeView,
  stockCountSnapshotsView,
  "category-review",
  "ingredient-dictionary",
  taxonomyView,
  taxonomyReviewView,
  "sync-log",
  "pos-admin",
  "shopee004-exceptions",
  "ky9-documents",
  "report-print-register",
  "pjk-documents",
];
export const adminViewKeys = [
  defaultAdminView,
  "branch-stock",
  "stock-check",
  "branch-stock-history",
  "stock-recommendations",
  "movement-trace",
  "stock-requests",
  "focus-products",
  "preorder",
  "members",
  "app-center",
  ...adminOnlyViews,
];

const ADMIN_VIEW_ROUTE_SEGMENTS = {
  receipts: "receipts",
  "branch-stock": "branch-stock",
  "stock-check": "stock-check",
  "branch-stock-history": "branch-stock-history",
  "stock-recommendations": "stock-recommendations",
  "movement-trace": "movement-trace",
  "stock-requests": "stock-requests",
  "focus-products": "focus-products",
  preorder: "preorder",
  members: "members",
  "app-center": "app-center",
  "pos-admin": "pos-admin",
  "shopee004-exceptions": "shopee004-exceptions",
  "ky9-documents": "ky9-documents",
  "report-print-register": "report-print-register",
  "pjk-documents": "pjk-documents",
  [stockCostAuditView]: "stock-cost-audit",
  [stockCountIntakeView]: "stock-count-intake",
  [stockCountSnapshotsView]: "stock-count-snapshots",
  "category-review": "category-review",
  "ingredient-dictionary": "ingredient-dictionary",
  [taxonomyView]: "taxonomy",
  [taxonomyReviewView]: "taxonomy-review",
  "sync-log": "sync-log",
};

const ADMIN_VIEW_BY_SEGMENT = Object.fromEntries(
  Object.entries(ADMIN_VIEW_ROUTE_SEGMENTS).map(([viewKey, segment]) => [segment, viewKey]),
);

export function canUseStockCheck({enabled,role,branchCode,actorBranchCode}) {
  return enabled === true && (role === "admin" || role === "branch" && branchCode === "001" && (actorBranchCode || branchCode) === "001");
}

export function getNavigationGroups(isAdminUser, hideDashboard = false, stockCheckAllowed = false) {
  return [
    { id: "company-apps", label: "SC App Center", shortLabel: "AP", items: [{label:"แอปบริษัท",view:"app-center",description:"ติดตั้งและอัปเดตแอปของ SC"}] },
    {
      id: "dashboard",
      label: "Dashboard",
      shortLabel: "DB",
      items: [
        { label: "สินค้าโฟกัส", view: "focus-products", description: "เป้าหมายสินค้าโปรโมชั่นและยอดขายสะสม" },
      ],
    },
    {
      id: "product-data",
      label: "ข้อมูลสินค้า",
      shortLabel: "PR",
      items: [
        { label: "ใบรับสินค้า", view: "receipts", description: "ตรวจใบรับสินค้าและโลโก้ Supplier" },
        { label: "สต็อกสาขา", view: "branch-stock", description: "สถานะสต็อกแยกตามสาขา" },
        ...(isAdminUser ? [{
          label: "รับข้อมูลเพื่อออกใบนับสต๊อก",
          view: stockCountSnapshotsView,
          description: "ตรวจยอดจาก POS1 ตามสาขา คลัง และรอบ",
        }, {
          label: "รับ Excel ผลนับสต๊อก",
          view: stockCountIntakeView,
          description: "ตรวจไฟล์ผลนับก่อนส่งเข้าสาขา",
        }] : []),
        ...(stockCheckAllowed ? [{label:"เช็คสินค้า",view:"stock-check",description:"ผลนับจาก PDA สาขา 001"}] : []),
        { label: "สต๊อกดูย้อนหลัง", view: "branch-stock-history", description: "ประวัติสต๊อกสะสมตามรอบเวลา sync" },
        { label: "คำแนะนำสต๊อก", view: "stock-recommendations", description: "ระบบแนะนำว่าควรถือสต๊อก ขอสาขาอื่น หรือซื้อเพิ่มเท่าไหร่" },
        { label: "คำขอสินค้า", view: "stock-requests", description: "ส่งและติดตามคำขอสินค้าระหว่างสาขา" },
        { label: "Movement & Transactions", view: "movement-trace", description: "ยอดรวม · รายการ transaction · เอกสาร" },
        ...(isAdminUser ? [{
          label: "ตรวจสอบต้นทุนสต๊อกสินค้า",
          view: stockCostAuditView,
          description: "ดูต้นทุนเฉลี่ยและมูลค่าคงเหลือต่อสาขา",
        }] : []),
      ],
    },
    {
      id: "documents",
      label: "เอกสาร ขย.9/10/11",
      shortLabel: "DC",
      adminOnly: true,
      items: [
        { label: "เอกสาร ขย.9", view: "ky9-documents", description: "ติดตามงวดเอกสารและข้อยุติของแต่ละสาขา" },
        { label: "ทะเบียนพิมพ์ ขย.9/10/11", view: "report-print-register", description: "ยืนยันสาขา รุ่น และหน้าที่พิมพ์กระดาษแล้ว" },
      ],
    },
    {
      id: "data-quality",
      label: "ตรวจสอบฐานข้อมูล",
      shortLabel: "DQ",
      adminOnly: true,
      items: [
        { label: "ตรวจหมวดสินค้า", view: "category-review", description: "review queue สำหรับยืนยันหมวดสินค้า" },
        { label: "พจนานุกรมสารสำคัญ", view: "ingredient-dictionary", description: "ดูแลฐานความรู้สารสำคัญ" },
        { label: "Product Taxonomy", view: taxonomyView, description: "กำหนดประเภทสินค้าและจัดประเภทอัตโนมัติ" },
        { label: "Taxonomy Review", view: taxonomyReviewView, description: "ยืนยันผล AI classification และจัดคิวตรวจทาน" },
        { label: "ประวัติ Sync", view: "sync-log", description: "สถานะและประวัติการ sync ข้อมูล" },
        { label: "ข้อยกเว้น Shopee 004", view: "shopee004-exceptions", description: "ตรวจคู่สินค้า หน่วย และยอดที่ยังต้องยืนยัน" },
        { label: "Ingredient Mapping", description: "supervision workflow ระยะถัดไป", disabled: true },
        { label: "Product Master", description: "ทะเบียนสินค้ากลาง", disabled: true },
      ],
    },
    {
      id: "customer-relations",
      label: "ลูกค้าสัมพันธ์",
      shortLabel: "CR",
      items: [
        { label: "พรีออเดอร์", view: "preorder", description: "รับและติดตามคำสั่งจองสินค้าล่วงหน้า" },
        { label: "สมาชิก", view: "members", description: "เตรียมพื้นที่สำหรับฟังก์ชันสมาชิก" },
        ...(isAdminUser ? [{ label: "แอดมิน", view: "pos-admin", description: "โปรแกรมหน้าร้านและสิทธิ์เครื่องที่อนุญาต" }] : []),
      ],
    },
    {
      id: "pharmacists",
      hasDropdown: true,
      label: "เภสัชกร",
      shortLabel: "RX",
      adminOnly: true,
      items: [{ label: "จภก. 1", view: "pjk-documents", description: "คลังเอกสารปฏิบัติหน้าที่แทน แยกเดือนและสาขา" }],
    },
  ].filter((group) => (!group.adminOnly || isAdminUser) && (!hideDashboard || group.id !== "dashboard"));
}

export function readAdminViewFromLocation() {
  if (typeof window === "undefined") return null;

  const hashSegment = window.location.hash.replace(/^#\/?/, "").trim().toLowerCase();
  if (hashSegment && ADMIN_VIEW_BY_SEGMENT[hashSegment]) {
    return ADMIN_VIEW_BY_SEGMENT[hashSegment];
  }

  const pathSegment = window.location.pathname
    .replace(/^\/+|\/+$/g, "")
    .split("/")[0]
    .trim()
    .toLowerCase();
  if (pathSegment && ADMIN_VIEW_BY_SEGMENT[pathSegment]) {
    return ADMIN_VIEW_BY_SEGMENT[pathSegment];
  }

  return null;
}

export function buildAdminViewHash(viewKey) {
  const segment = ADMIN_VIEW_ROUTE_SEGMENTS[viewKey];
  if (!segment || viewKey === defaultAdminView) {
    return "";
  }
  return `#/${segment}`;
}
