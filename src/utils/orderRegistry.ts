import type {
  AddonId,
  DeliverableFormatId,
  FestivalAudienceId,
  ServiceCategoryId,
  UsageRightsId,
  VocalToneId,
} from './serviceBriefEngine';

export interface StoredClientOrder {
  invoiceId: string;
  createdAtIso: string;
  clientEmailNormalized: string;
  clientName: string;
  clientEmail: string;
  companyName: string;
  vatOrTaxId: string;
  projectTitle: string;
  categoryId: ServiceCategoryId;
  festivalAudienceId: FestivalAudienceId;
  toneId: VocalToneId;
  formatId: DeliverableFormatId;
  wordCount: number;
  festivalTrackCount: number;
  scriptText: string;
  pronunciationNotes: string;
  referenceUrl: string;
  usageId: UsageRightsId;
  addons: AddonId[];
  studioTotalUsd: number;
}

const STORAGE_KEY = 'scripten_orders_by_email_v2';

export function normalizeClientEmail(email: string): string {
  return email.trim().toLowerCase();
}

function readStore(): Record<string, StoredClientOrder[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(data: Record<string, StoredClientOrder[]>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

/** Looks up prior orders saved under normalized email identifier. */
export function findOrdersByEmail(email: string): StoredClientOrder[] {
  const key = normalizeClientEmail(email);
  if (!key) return [];
  const store = readStore();
  return Array.isArray(store[key]) ? store[key] : [];
}

/** Saves or updates an order keyed cleanly by normalized client email. */
export function saveOrderToRegistry(order: StoredClientOrder): void {
  const key = normalizeClientEmail(order.clientEmail);
  if (!key) return;
  const store = readStore();
  const existing = Array.isArray(store[key]) ? store[key] : [];
  const filtered = existing.filter((o) => o.invoiceId !== order.invoiceId);
  store[key] = [{ ...order, clientEmailNormalized: key }, ...filtered].slice(0, 20);
  writeStore(store);
}
