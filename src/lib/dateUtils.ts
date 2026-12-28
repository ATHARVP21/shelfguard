import type { CurrencyCode, ExpiryItem, UrgencyBucket } from '../types';

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(days: number, baseIso?: string): string {
  const base = baseIso ? new Date(`${baseIso}T12:00:00`) : new Date();
  base.setHours(12, 0, 0, 0);
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsIso(months: number, baseIso?: string): string {
  const base = baseIso ? new Date(`${baseIso}T12:00:00`) : new Date();
  base.setHours(12, 0, 0, 0);
  const targetMonth = base.getMonth() + months;
  base.setMonth(targetMonth);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function daysUntilExpiry(expiryIso: string): number {
  const today = new Date(`${todayIso()}T00:00:00`).getTime();
  const target = new Date(`${expiryIso}T00:00:00`).getTime();
  return Math.round((target - today) / 86400000);
}

export function getUrgencyBucket(item: Pick<ExpiryItem, 'status' | 'expiryDate'>): UrgencyBucket {
  if (
    item.status === 'consumed' ||
    item.status === 'sold_clearance' ||
    item.status === 'expired_discarded'
  ) {
    return 'archived';
  }
  const days = daysUntilExpiry(item.expiryDate);
  if (days < 0) return 'expired';
  if (days <= 3) return 'critical';
  if (days <= 14) return 'warning';
  return 'safe';
}

export function formatDaysBadge(expiryIso: string): string {
  const d = daysUntilExpiry(expiryIso);
  if (d < -1) return `Expired ${Math.abs(d)}d ago`;
  if (d === -1) return 'Expired yesterday';
  if (d === 0) return 'Expires today';
  if (d === 1) return '1 day left';
  if (d <= 30) return `${d} days left`;
  const months = Math.floor(d / 30);
  return months === 1 ? '~1 month left' : `~${months} months left`;
}

export function formatMoney(amount: number, currency: CurrencyCode = 'INR'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  }).format(safe);
}

export function formatDisplayDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const dt = new Date(`${iso}T12:00:00`);
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}
