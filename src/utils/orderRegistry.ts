import {
  ORDER_INPUT_LIMITS,
  type AddonId,
  type DeliverableFormatId,
  type FestivalAudienceId,
  type ServiceCategoryId,
  type UsageRightsId,
  type VocalToneId,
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

function isValidStoredOrder(item: unknown): item is StoredClientOrder {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const o = item as Record<string, unknown>;
  return (
    typeof o.invoiceId === 'string' &&
    typeof o.clientName === 'string' &&
    typeof o.clientEmail === 'string' &&
    typeof o.projectTitle === 'string' &&
    typeof o.wordCount === 'number' &&
    typeof o.studioTotalUsd === 'number' &&
    Array.isArray(o.addons)
  );
}

function readStore(): Record<string, StoredClientOrder[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const validated: Record<string, StoredClientOrder[]> = {};
    for (const [k, list] of Object.entries(parsed as Record<string, unknown>)) {
      if (!Array.isArray(list)) continue;
      const validList = list.filter(isValidStoredOrder).map((entry) => ({
        ...entry,
        companyName: typeof entry.companyName === 'string' ? entry.companyName : '',
        vatOrTaxId: typeof entry.vatOrTaxId === 'string' ? entry.vatOrTaxId : '',
        scriptText: typeof entry.scriptText === 'string' ? entry.scriptText : '',
        pronunciationNotes: typeof entry.pronunciationNotes === 'string' ? entry.pronunciationNotes : '',
        referenceUrl: typeof entry.referenceUrl === 'string' ? entry.referenceUrl : '',
      }));
      if (validList.length > 0) validated[k] = validList;
    }
    return validated;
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
  // Store strictly a non-NDA booking summary in localStorage (never persist full scripts or Tax IDs)
  const clamped: StoredClientOrder = {
    ...order,
    clientEmailNormalized: key,
    vatOrTaxId: '',
    projectTitle: order.projectTitle.slice(0, ORDER_INPUT_LIMITS.projectTitle),
    scriptText: '',
    pronunciationNotes: order.pronunciationNotes.slice(0, ORDER_INPUT_LIMITS.pronunciationNotes),
    referenceUrl: order.referenceUrl.slice(0, ORDER_INPUT_LIMITS.referenceUrl),
  };
  store[key] = [clamped, ...filtered].slice(0, 15);
  writeStore(store);
}

/** Clears saved local browser order history for privacy on shared devices. */
export function clearSavedOrderHistory(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Safe fallback
  }
}
