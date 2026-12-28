import { useEffect, useState } from 'react';
import { BadgePercent, CheckCircle2, MessageCircle, Printer, X } from 'lucide-react';
import type { ExpiryItem } from '../types';
import { formatDisplayDate, formatMoney } from '../lib/dateUtils';
import { buildWhatsAppMessage, openPrintableClearanceTag } from '../lib/exporters';

interface ClearanceModalProps {
  item: ExpiryItem | null;
  onClose: () => void;
  onApplyDiscount: (item: ExpiryItem, discountPercent: number) => Promise<void>;
  onMarkSoldClearance: (item: ExpiryItem, discountPercent: number, soldQty: number) => Promise<void>;
}

export function ClearanceModal({
  item,
  onClose,
  onApplyDiscount,
  onMarkSoldClearance,
}: ClearanceModalProps) {
  const [discountPercent, setDiscountPercent] = useState(25);
  const [soldQty, setSoldQty] = useState('1');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!item) return;
    setDiscountPercent(item.discountPercent || 25);
    setSoldQty(String(item.quantity));
  }, [item]);

  if (!item) return null;

  const originalUnit = item.unitPrice || 0;
  const clearanceUnit = Math.max(0, Math.round(originalUnit * (1 - discountPercent / 100) * 100) / 100);
  const qtyNum = Math.max(0.1, Math.min(item.quantity, Number(soldQty) || item.quantity));
  const recoveredTotal = Math.round(clearanceUnit * qtyNum * 100) / 100;
  const fullTotal = Math.round(originalUnit * qtyNum * 100) / 100;

  const previewItem: ExpiryItem = {
    ...item,
    status: 'discounted',
    discountPercent,
    clearancePrice: clearanceUnit,
  };
  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(buildWhatsAppMessage(previewItem))}`;

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="clearance-modal-title">
      <div className="modal-sheet modal-compact">
        <div className="modal-header">
          <div>
            <h2 id="clearance-modal-title">Clearance & Cash Recovery</h2>
            <p className="modal-subtitle">
              Turn near-expiry stock into immediate revenue before {formatDisplayDate(item.expiryDate)}.
            </p>
          </div>
          <button
            id="btn-close-clearance-modal"
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close clearance modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="clearance-item-summary">
            <div>
              <strong>{item.name}</strong>
              <p>
                {item.quantity} {item.unit} • MRP {formatMoney(originalUnit, item.currency)} each
              </p>
            </div>
            <span className="urgency-badge badge-warning">Expires {formatDisplayDate(item.expiryDate)}</span>
          </div>

          <div className="form-field">
            <div className="label-row">
              <label htmlFor="discount-range-input" className="field-label">
                Markdown Discount: <strong>{discountPercent}% OFF</strong>
              </label>
              <div className="date-preset-row">
                {[15, 25, 40, 50].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={`chip-btn ${discountPercent === pct ? 'active-chip' : ''}`}
                    onClick={() => setDiscountPercent(pct)}
                  >
                    {pct}%
                  </button>
                ))}
              </div>
            </div>
            <input
              id="discount-range-input"
              type="range"
              min="5"
              max="75"
              step="5"
              value={discountPercent}
              onChange={(e) => setDiscountPercent(Number(e.target.value))}
              className="range-slider"
            />
          </div>

          <div className="clearance-metrics">
            <div className="metric-box">
              <span>New Tag Price</span>
              <strong>{formatMoney(clearanceUnit, item.currency)}</strong>
            </div>
            <div className="metric-box">
              <span>Potential Loss Prevented</span>
              <strong className="text-emerald">{formatMoney(recoveredTotal, item.currency)}</strong>
            </div>
            <div className="metric-box">
              <span>Full Retail Value</span>
              <span>{formatMoney(fullTotal, item.currency)}</span>
            </div>
          </div>

          <div className="form-field">
            <label htmlFor="clearance-sold-qty" className="field-label">
              Units Being Cleared / Sold ({item.unit})
            </label>
            <input
              id="clearance-sold-qty"
              type="number"
              min="0.1"
              max={item.quantity}
              step="any"
              className="text-input"
              value={soldQty}
              onChange={(e) => setSoldQty(e.target.value)}
            />
          </div>

          <div className="clearance-action-grid">
            <button
              id="btn-print-shelf-tag"
              type="button"
              className="btn btn-secondary"
              onClick={() => openPrintableClearanceTag(item, discountPercent)}
            >
              <Printer size={16} />
              Print Price Tag
            </button>
            <a
              id="btn-whatsapp-deal"
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
            >
              <MessageCircle size={16} />
              Share Deal on WhatsApp
            </a>
          </div>

          <div className="modal-footer">
            <button
              id="btn-mark-discounted"
              type="button"
              className="btn btn-secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onApplyDiscount(item, discountPercent);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <BadgePercent size={16} />
              Keep Listed at {discountPercent}% Off
            </button>
            <button
              id="btn-mark-sold-clearance"
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onMarkSoldClearance(item, discountPercent, qtyNum);
                  onClose();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <CheckCircle2 size={16} />
              Mark Sold & Log {formatMoney(recoveredTotal, item.currency)} Saved
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
