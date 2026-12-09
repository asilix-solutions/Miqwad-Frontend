/**
 * In-process mock for Dealer Dashboard — dues.
 *
 * Products no longer live here: a dealer "product" is a real
 * `/api/provider-services` row (see `providerServicesApi.ts`), never routed
 * through this always-mocked `dealer/` bridge. The seed products below are
 * kept as internal, non-exposed data purely to build the order
 * seed line items — they are not the dealer module's `Product` type and no
 * `dealer/products` endpoint is matched anymore.
 */
import type { AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { AxiosHeaders } from "axios";
import type { OrderStatus, DealerDues } from "../../../modules/dealer/types";

/** Internal-only seed shape for order line items — not the dealer `Product` API type. */
interface SeedProduct {
  id: string;
  nameAr: string;
  nameEn: string;
  sku: string;
  price: number;
  stockQty: number;
}

/**
 * Internal-only seed order — dealer orders are LIVE now, so this shape exists
 * purely to feed the (still-mocked) dues figures.
 */
interface SeedOrder {
  id: string;
  status: OrderStatus;
  subtotal: number;
  commissionAmount: number;
  createdAt: string;
}

interface DealerDb {
  products: Record<string, SeedProduct>;
  orders: Record<string, SeedOrder>;
  dues: Record<string, DealerDues>;
  nextId: number;
  seeded: boolean;
}

const DEALER_DB_KEY = "maqwad.dealer.mockDb";
const MOCK_SEED_VERSION = 4; // bumped: dropped shipments (feature removed from the dealer dashboard)
const MOCK_SEED_VERSION_KEY = "maqwad.dealer.mockSeedVersion";
const DEALER_ID = "7"; // Matches seed_provider_7's numeric ID (which is used as providerId in FE state)
const COMMISSION_RATE = 5;

function loadDb(): DealerDb {
  try {
    const storedVersionStr = localStorage.getItem(MOCK_SEED_VERSION_KEY);
    const storedVersion = storedVersionStr ? parseInt(storedVersionStr, 10) : 0;

    if (storedVersion !== MOCK_SEED_VERSION) {
      localStorage.removeItem(DEALER_DB_KEY);
      localStorage.setItem(MOCK_SEED_VERSION_KEY, MOCK_SEED_VERSION.toString());
      return { products: {}, orders: {}, dues: {}, nextId: 1000, seeded: false };
    }

    const raw = localStorage.getItem(DEALER_DB_KEY);
    if (raw) return JSON.parse(raw) as DealerDb;
  } catch {
    /* ignore */
  }
  return { products: {}, orders: {}, dues: {}, nextId: 1000, seeded: false };
}

function saveDb(db: DealerDb): void {
  localStorage.setItem(DEALER_DB_KEY, JSON.stringify(db));
}

function ok<T>(config: InternalAxiosRequestConfig, data: T, status = 200): AxiosResponse<T> {
  return {
    data,
    status,
    statusText: "OK",
    headers: new AxiosHeaders(),
    config,
  };
}

function seedIfEmpty(db: DealerDb): void {
  if (db.seeded) return;
  const now = new Date().toISOString();

  // 1. Products — seed data only, used to build order line-item snapshots below.
  const productsSeed: SeedProduct[] = [
    { id: "", nameAr: "بطارية سيارة 60 أمبير", nameEn: "60 Ah Car Battery", sku: "BAT-60A", price: 350, stockQty: 100 },
    { id: "", nameAr: "بطارية سيارة 80 أمبير", nameEn: "80 Ah Car Battery", sku: "BAT-80A", price: 450, stockQty: 45 },
    { id: "", nameAr: "زيت محرك 5W-30", nameEn: "5W-30 Engine Oil", sku: "OIL-5W30", price: 120, stockQty: 200 },
  ];

  for (const p of productsSeed) {
    const id = `prod_${db.nextId++}`;
    db.products[id] = { ...p, id };
  }

  // 2. Orders
  const productKeys = Object.keys(db.products);
  const p1 = db.products[productKeys[0]];
  const p2 = db.products[productKeys[1]];
  const p3 = db.products[productKeys[2]];

  const ordersSeed: Array<{ customer: string; status: OrderStatus; items: Array<{p: SeedProduct; qty: number}> }> = [
    { customer: "أحمد عبدالله", status: "new", items: [{p: p1, qty: 1}, {p: p2, qty: 2}] },
    { customer: "خالد محمد", status: "preparing", items: [{p: p3, qty: 4}] },
    { customer: "سالم الفهد", status: "shipped", items: [{p: p1, qty: 1}] },
    { customer: "فاطمة سعد", status: "delivered", items: [{p: p1, qty: 2}, {p: p3, qty: 1}] },
    { customer: "نورة علي", status: "delivered", items: [{p: p2, qty: 1}] },
    { customer: "يوسف زيد", status: "cancelled", items: [{p: p3, qty: 1}] },
  ];

  let grossSales = 0;

  for (const o of ordersSeed) {
    const id = `ord_${db.nextId++}`;
    
    const subtotal = o.items.reduce((sum, i) => sum + i.p.price * i.qty, 0);
    const commissionAmount = subtotal * (COMMISSION_RATE / 100);

    db.orders[id] = {
      id,
      status: o.status,
      subtotal,
      commissionAmount,
      createdAt: now,
    };

    if (o.status === "delivered") {
      grossSales += subtotal;
    }
  }

  const totalCommission = grossSales * (COMMISSION_RATE / 100);
  const outstandingDebt = 650.50; // Scenario: > 500 to show debtAlert

  db.dues[DEALER_ID] = {
    dealerId: DEALER_ID,
    commissionRate: COMMISSION_RATE,
    grossSales,
    totalCommission,
    netEarnings: grossSales - totalCommission,
    outstandingDebt,
    debtAlert: outstandingDebt > 500,
    updatedAt: now,
  };

  db.seeded = true;
  saveDb(db);
}

export async function tryDealerMock(
  config: InternalAxiosRequestConfig,
): Promise<AxiosResponse | null> {
  const url = (config.url ?? "").replace(/^\/+|\/+$/g, "");
  const method = (config.method ?? "get").toLowerCase();

  if (!url.startsWith("dealer/")) return null;

  const db = loadDb();
  seedIfEmpty(db);

  const path = url.split("?")[0];

  // NOTE: dealer orders are now LIVE (`GET /api/Orders`) — no mock routes here.
  // The seeded `db.orders` below are kept only to compute the (still-mocked)
  // dues figures from "delivered" orders.

  if (path === "dealer/dues" && method === "get") {
    // Compute dynamically from current orders so dues reflect real activity.
    // FUTURE: real settlement/debt ledger from backend.
    const allOrders = Object.values(db.orders);
    const delivered = allOrders.filter((o) => o.status === "delivered");
    const grossSales = delivered.reduce((sum, o) => sum + o.subtotal, 0);
    const totalCommission = delivered.reduce((sum, o) => sum + o.commissionAmount, 0);
    const netEarnings = grossSales - totalCommission;
    const outstandingDebt = db.dues[DEALER_ID]?.outstandingDebt ?? 650.50;
    const computed: DealerDues = {
      dealerId: DEALER_ID,
      commissionRate: COMMISSION_RATE,
      grossSales,
      totalCommission,
      netEarnings,
      outstandingDebt,
      debtAlert: outstandingDebt > 500,
      updatedAt: new Date().toISOString(),
    };
    return ok(config, computed);
  }

  return null;
}
