import type { ExpiryItem } from '../types';
import { formatDaysBadge, formatDisplayDate, formatMoney } from './dateUtils';

export function exportItemsCsv(items: ExpiryItem[]): void {
  const headers = [
    'Name',
    'Brand',
    'Category',
    'Status',
    'Expiry Date',
    'Mfg Date',
    'Quantity',
    'Unit',
    'Unit Price',
    'Total Value',
    'Currency',
    'Discount %',
    'Recovered Value',
    'Barcode',
    'Batch/Lot',
    'Location',
    'Supplier',
    'Entry Method',
    'Notes',
  ];

  const escapeCell = (val: unknown) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows = items.map((item) => [
    item.name,
    item.brand,
    item.category,
    item.status,
    item.expiryDate,
    item.mfgDate,
    item.quantity,
    item.unit,
    item.unitPrice,
    (item.quantity * item.unitPrice).toFixed(2),
    item.currency,
    item.discountPercent ?? 0,
    item.recoveredValue ?? 0,
    item.barcode,
    item.batchNumber,
    item.location,
    item.supplier,
    item.entryMethod,
    item.notes,
  ]);

  const csv = [headers, ...rows].map((r) => r.map(escapeCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shelfguard-inventory-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function buildWhatsAppMessage(item: ExpiryItem): string {
  const isClearance = item.status === 'discounted' && item.discountPercent && item.clearancePrice !== undefined;
  if (isClearance) {
    return [
      `FRESH CLEARANCE DEAL - ${item.discountPercent}% OFF!`,
      `${item.name}${item.brand ? ` (${item.brand})` : ''}`,
      `Original Price: ${formatMoney(item.unitPrice, item.currency)} -> Now ONLY ${formatMoney(item.clearancePrice || item.unitPrice, item.currency)}!`,
      `Best Before: ${formatDisplayDate(item.expiryDate)} (${item.quantity} ${item.unit} available)`,
      item.location ? `Pickup / Shelf: ${item.location}` : '',
      `Reply to reserve yours today!`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `ShelfGuard Expiry Reminder`,
    `Item: ${item.name}${item.brand ? ` (${item.brand})` : ''}`,
    `Status: ${formatDaysBadge(item.expiryDate)} (${formatDisplayDate(item.expiryDate)})`,
    `Qty: ${item.quantity} ${item.unit} | Value: ${formatMoney(item.quantity * item.unitPrice, item.currency)}`,
    item.batchNumber ? `Batch: ${item.batchNumber}` : '',
    item.location ? `Location: ${item.location}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function openPrintableClearanceTag(item: ExpiryItem, discountPercent: number): void {
  const discountedPrice = Math.max(0, Math.round(item.unitPrice * (1 - discountPercent / 100) * 100) / 100);
  const popup = window.open('', '_blank', 'width=520,height=640');
  if (!popup) return;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  popup.document.write(`<!doctype html>
<html>
<head>
  <title>Clearance Tag - ${esc(item.name)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; padding: 24px; background: #faf8f4; color: #0f172a; }
    .tag { max-width: 400px; margin: 0 auto; border: 3px dashed #0b3b2e; border-radius: 16px; background: #fff; padding: 24px; }
    .badge { display: inline-block; background: #d97706; color: #fff; font-weight: 800; font-size: 18px; padding: 6px 14px; border-radius: 999px; letter-spacing: 0.04em; }
    h1 { font-size: 22px; margin: 14px 0 6px; color: #0b3b2e; }
    .meta { font-size: 13px; color: #475569; margin-bottom: 16px; }
    .prices { display: flex; align-items: baseline; gap: 16px; padding: 14px 0; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
    .old { text-decoration: line-through; color: #94a3b8; font-size: 20px; }
    .new { font-size: 38px; font-weight: 800; color: #0b3b2e; }
    .foot { margin-top: 14px; font-size: 12px; color: #475569; display: flex; justify-content: space-between; }
    .btn { margin-top: 20px; width: 100%; padding: 12px; background: #0b3b2e; color: #fff; border: 0; border-radius: 10px; font-weight: 700; cursor: pointer; }
    @media print { .btn { display: none; } body { background: #fff; padding: 0; } }
  </style>
</head>
<body>
  <div class="tag">
    <span class="badge">SAVE ${discountPercent}% TODAY</span>
    <h1>${esc(item.name)}</h1>
    <div class="meta">${esc(item.brand || 'Fresh Clearance')} ${item.batchNumber ? `• Batch ${esc(item.batchNumber)}` : ''}</div>
    <div class="prices">
      <span class="old">${esc(formatMoney(item.unitPrice, item.currency))}</span>
      <span class="new">${esc(formatMoney(discountedPrice, item.currency))}</span>
    </div>
    <div class="foot">
      <span>Best Before: <strong>${esc(formatDisplayDate(item.expiryDate))}</strong></span>
      <span>${esc(item.barcode || item.location || 'ShelfGuard Verified')}</span>
    </div>
    <button class="btn" onclick="window.print()">Print Shelf Tag</button>
  </div>
</body>
</html>`);
  popup.document.close();
}

export async function downloadIcsReminders(items: ExpiryItem[]): Promise<void> {
  const response = await fetch('/api/calendar-ics', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: items.map((i) => ({
        name: i.name,
        expiryDate: i.expiryDate,
        category: i.category,
        location: i.location,
        quantity: i.quantity,
        unit: i.unit,
        reminderDays: i.reminderDays,
      })),
    }),
  });
  if (!response.ok) {
    throw new Error('Could not generate calendar file');
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'shelfguard-reminders.ics';
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
