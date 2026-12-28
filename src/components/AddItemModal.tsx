import { useEffect, useMemo, useState } from 'react';
import { Barcode, Camera, CheckCircle2, Code2, Keyboard, Loader2, Search, X } from 'lucide-react';
import type {
  BarcodeLookupResult,
  CategoryId,
  CurrencyCode,
  EntryMethod,
  ExpiryItem,
  SkuTemplate,
  WorkspaceMode,
} from '../types';
import { addDaysIso, addMonthsIso, formatDisplayDate, todayIso } from '../lib/dateUtils';
import { parseSmartCode } from '../lib/codeParser';
import { CATEGORY_META } from '../lib/plans';
import { BarcodeAndOcrScanner } from './BarcodeAndOcrScanner';

interface AddItemModalProps {
  isOpen: boolean;
  initialMethod: EntryMethod;
  editingItem: ExpiryItem | null;
  workspaceMode: WorkspaceMode;
  currency: CurrencyCode;
  defaultLeadDays: number[];
  skuCatalog: SkuTemplate[];
  onClose: () => void;
  onSave: (
    payload: Omit<ExpiryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    saveAsSku: boolean
  ) => Promise<void>;
}

const CODE_SAMPLES = [
  { label: 'GS1 Pharma', value: '(01)08906000012345(17)270518(10)PH442' },
  { label: 'Mfg + 12M', value: 'MFG:2026-06-15+12M' },
  { label: 'Julian 27095', value: '27095' },
  { label: 'Cosmetic 6M PAO', value: 'PAO 6M' },
  { label: 'Quick SKU MILK-1L', value: 'MILK-1L' },
  { label: 'ShelfGuard QR', value: 'SG|Greek Yogurt 400g|2027-01-05|GY21|120' },
];

export function AddItemModal({
  isOpen,
  initialMethod,
  editingItem,
  workspaceMode,
  currency,
  defaultLeadDays,
  skuCatalog,
  onClose,
  onSave,
}: AddItemModalProps) {
  const [activeTab, setActiveTab] = useState<EntryMethod>(initialMethod);
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState<CategoryId>('groceries');
  const [barcode, setBarcode] = useState('');
  const [rawCode, setRawCode] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [location, setLocation] = useState(workspaceMode === 'business' ? 'Aisle 1' : 'Fridge');
  const [supplier, setSupplier] = useState('');
  const [expiryDate, setExpiryDate] = useState(addDaysIso(7));
  const [mfgDate, setMfgDate] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('packs');
  const [unitPrice, setUnitPrice] = useState('0');
  const [reminderDays, setReminderDays] = useState<number[]>(defaultLeadDays);
  const [notes, setNotes] = useState('');
  const [saveAsSku, setSaveAsSku] = useState(false);

  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupNotice, setLookupNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setFormError('');
    setLookupNotice('');
    if (editingItem) {
      setActiveTab(editingItem.entryMethod || 'manual');
      setName(editingItem.name);
      setBrand(editingItem.brand || '');
      setCategory(editingItem.category);
      setBarcode(editingItem.barcode || '');
      setRawCode(editingItem.rawCode || '');
      setBatchNumber(editingItem.batchNumber || '');
      setLocation(editingItem.location || '');
      setSupplier(editingItem.supplier || '');
      setExpiryDate(editingItem.expiryDate);
      setMfgDate(editingItem.mfgDate || '');
      setQuantity(String(editingItem.quantity));
      setUnit(editingItem.unit || 'packs');
      setUnitPrice(String(editingItem.unitPrice));
      setReminderDays(editingItem.reminderDays?.length ? editingItem.reminderDays : defaultLeadDays);
      setNotes(editingItem.notes || '');
      setSaveAsSku(false);
    } else {
      setActiveTab(initialMethod);
      setName('');
      setBrand('');
      setCategory('groceries');
      setBarcode('');
      setRawCode('');
      setBatchNumber('');
      setLocation(workspaceMode === 'business' ? 'Main Shelf A1' : 'Kitchen Fridge');
      setSupplier('');
      setExpiryDate(addDaysIso(7));
      setMfgDate('');
      setQuantity('1');
      setUnit('packs');
      setUnitPrice('');
      setReminderDays(defaultLeadDays);
      setNotes('');
      setSaveAsSku(initialMethod === 'barcode');
    }
  }, [isOpen, initialMethod, editingItem, workspaceMode, defaultLeadDays]);

  const parsedCode = useMemo(() => parseSmartCode(rawCode), [rawCode]);

  if (!isOpen) return null;

  async function lookupBarcodeProduct(codeToLookup: string) {
    const clean = codeToLookup.trim();
    if (!clean) return;
    setLookupLoading(true);
    setLookupNotice('');

    // First check user's saved SKU catalog
    const localSku = skuCatalog.find((s) => s.code.toLowerCase() === clean.toLowerCase());
    if (localSku) {
      setName(localSku.name);
      setBrand(localSku.brand || '');
      setCategory(localSku.category);
      setUnit(localSku.defaultUnit || 'packs');
      setUnitPrice(String(localSku.defaultPrice ?? 0));
      if (localSku.defaultLocation) setLocation(localSku.defaultLocation);
      if (localSku.defaultShelfLifeDays > 0) {
        setExpiryDate(addDaysIso(localSku.defaultShelfLifeDays));
      }
      setLookupNotice(`Matched from your saved SKU Catalog (${localSku.name})`);
      setLookupLoading(false);
      return;
    }

    try {
      const resp = await fetch(`/api/barcode/${encodeURIComponent(clean)}`);
      if (resp.ok) {
        const data = (await resp.json()) as BarcodeLookupResult;
        if (data.found) {
          setName(data.name || '');
          setBrand(data.brand || '');
          setCategory(data.category || 'groceries');
          setUnit(data.defaultUnit || 'packs');
          if (data.defaultPrice > 0) setUnitPrice(String(data.defaultPrice));
          if (data.defaultShelfLifeDays > 0) {
            setExpiryDate(addDaysIso(data.defaultShelfLifeDays));
          }
          setLookupNotice(
            `Auto-filled from ${
              data.source === 'shelfguard_catalog' ? 'Retail Catalog' : 'Open Food Facts'
            }. Confirm the exact printed expiry date below.`
          );
          setSaveAsSku(true);
        } else {
          setLookupNotice('New barcode detected. Enter product details once and save it to your SKU Catalog!');
          setSaveAsSku(true);
        }
      }
    } catch {
      setLookupNotice('Offline barcode detected. Fill in details below.');
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleBarcodeScanOrInput(scannedText: string) {
    const parsed = parseSmartCode(scannedText);
    if (parsed.matched && (parsed.expiryDate || parsed.batchNumber || parsed.name)) {
      setRawCode(scannedText);
      if (parsed.name) setName(parsed.name);
      if (parsed.brand) setBrand(parsed.brand);
      if (parsed.category) setCategory(parsed.category);
      if (parsed.expiryDate) setExpiryDate(parsed.expiryDate);
      if (parsed.mfgDate) setMfgDate(parsed.mfgDate);
      if (parsed.batchNumber) setBatchNumber(parsed.batchNumber);
      if (parsed.unitPrice !== undefined) setUnitPrice(String(parsed.unitPrice));
      if (parsed.barcode) {
        setBarcode(parsed.barcode);
        await lookupBarcodeProduct(parsed.barcode);
      } else {
        setLookupNotice(`Decoded ${parsed.formatLabel}!`);
      }
    } else {
      const cleanBarcode = scannedText.trim();
      setBarcode(cleanBarcode);
      await lookupBarcodeProduct(cleanBarcode);
    }
  }

  async function applyParsedCode() {
    if (!parsedCode.matched) return;
    if (parsedCode.name) setName(parsedCode.name);
    if (parsedCode.brand) setBrand(parsedCode.brand);
    if (parsedCode.category) setCategory(parsedCode.category);
    if (parsedCode.unit) setUnit(parsedCode.unit);
    if (parsedCode.unitPrice !== undefined) setUnitPrice(String(parsedCode.unitPrice));
    if (parsedCode.location) setLocation(parsedCode.location);
    if (parsedCode.expiryDate) setExpiryDate(parsedCode.expiryDate);
    if (parsedCode.mfgDate) setMfgDate(parsedCode.mfgDate);
    if (parsedCode.batchNumber) setBatchNumber(parsedCode.batchNumber);
    if (parsedCode.notes) setNotes(parsedCode.notes);
    if (parsedCode.barcode) {
      setBarcode(parsedCode.barcode);
      if (!parsedCode.name) {
        await lookupBarcodeProduct(parsedCode.barcode);
      }
    }
  }

  function toggleReminderDay(day: number) {
    setReminderDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => b - a)
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError('');

    if (!name.trim()) {
      setFormError('Please enter a product or item name.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      setFormError('Please select a valid expiry date.');
      return;
    }
    const numQty = Math.min(1000000, Math.max(0.01, Number(quantity) || 1));
    const numPrice = Math.min(10000000, Math.max(0, Number(unitPrice) || 0));

    setSaving(true);
    try {
      const itemPayload: Omit<ExpiryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'> = {
        workspaceMode,
        name: name.trim().slice(0, 120),
        brand: brand.trim().slice(0, 80),
        category,
        entryMethod: activeTab,
        barcode: barcode.trim().slice(0, 64),
        rawCode: rawCode.trim().slice(0, 200),
        batchNumber: batchNumber.trim().slice(0, 64),
        location: location.trim().slice(0, 80),
        supplier: supplier.trim().slice(0, 80),
        expiryDate,
        mfgDate: /^\d{4}-\d{2}-\d{2}$/.test(mfgDate) ? mfgDate : '',
        quantity: numQty,
        unit: unit.trim().slice(0, 24) || 'pcs',
        unitPrice: numPrice,
        currency,
        reminderDays: reminderDays.length ? reminderDays : [7, 1, 0],
        status: editingItem?.status || 'active',
        notes: notes.trim().slice(0, 500),
      };
      if (typeof editingItem?.discountPercent === 'number') {
        itemPayload.discountPercent = editingItem.discountPercent;
      }
      if (typeof editingItem?.clearancePrice === 'number') {
        itemPayload.clearancePrice = editingItem.clearancePrice;
      }
      if (typeof editingItem?.recoveredValue === 'number') {
        itemPayload.recoveredValue = editingItem.recoveredValue;
      }
      await onSave(itemPayload, saveAsSku);
      onClose();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save item.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="add-modal-title">
      <div className="modal-sheet">
        <div className="modal-header">
          <div>
            <h2 id="add-modal-title">
              {editingItem ? 'Edit Tracked Item' : 'Add Expiry Date'}
            </h2>
            <p className="modal-subtitle">
              Add manually, decode a batch/GS1/SKU code, scan a barcode, or extract from a label photo.
            </p>
          </div>
          <button
            id="btn-close-add-modal"
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={20} />
          </button>
        </div>

        <div className="entry-tabs" role="tablist" aria-label="Entry methods">
          <button
            id="tab-entry-manual"
            type="button"
            role="tab"
            aria-selected={activeTab === 'manual'}
            className={`entry-tab ${activeTab === 'manual' ? 'active' : ''}`}
            onClick={() => setActiveTab('manual')}
          >
            <Keyboard size={15} />
            Manual
          </button>
          <button
            id="tab-entry-code"
            type="button"
            role="tab"
            aria-selected={activeTab === 'code'}
            className={`entry-tab ${activeTab === 'code' ? 'active' : ''}`}
            onClick={() => setActiveTab('code')}
          >
            <Code2 size={15} />
            By Code
          </button>
          <button
            id="tab-entry-barcode"
            type="button"
            role="tab"
            aria-selected={activeTab === 'barcode'}
            className={`entry-tab ${activeTab === 'barcode' ? 'active' : ''}`}
            onClick={() => setActiveTab('barcode')}
          >
            <Barcode size={15} />
            Barcode / QR
          </button>
          <button
            id="tab-entry-ocr"
            type="button"
            role="tab"
            aria-selected={activeTab === 'ocr'}
            className={`entry-tab ${activeTab === 'ocr' ? 'active' : ''}`}
            onClick={() => setActiveTab('ocr')}
          >
            <Camera size={15} />
            Photo OCR
          </button>
        </div>

        <div className="modal-body">
          {activeTab === 'code' && (
            <div className="code-decoder-box">
              <label htmlFor="smart-code-input" className="field-label">
                Enter GS1-128, QR Code, Mfg+ShelfLife, Julian Date, Cosmetic PAO, or Quick SKU
              </label>
              <div className="inline-input-row">
                <input
                  id="smart-code-input"
                  type="text"
                  className="text-input mono"
                  placeholder="e.g. (01)08906000012345(17)270518(10)LOT9 or MFG:2026-06-01+12M"
                  value={rawCode}
                  onChange={(e) => setRawCode(e.target.value)}
                />
                <button
                  id="btn-apply-smart-code"
                  type="button"
                  className="btn btn-primary"
                  disabled={!parsedCode.matched}
                  onClick={applyParsedCode}
                >
                  Apply Code
                </button>
              </div>

              <div className="quick-test-strip">
                <span className="quick-test-label">Try sample codes:</span>
                {CODE_SAMPLES.map((sample) => (
                  <button
                    key={sample.label}
                    type="button"
                    className="chip-btn"
                    onClick={() => setRawCode(sample.value)}
                  >
                    {sample.label}
                  </button>
                ))}
              </div>

              {rawCode.trim() && (
                <div className={`code-preview ${parsedCode.matched ? 'matched' : 'unmatched'}`}>
                  <div className="code-preview-head">
                    <strong>{parsedCode.formatLabel}</strong>
                    {parsedCode.matched && <CheckCircle2 size={15} />}
                  </div>
                  {parsedCode.matched && (
                    <div className="code-preview-grid">
                      {parsedCode.expiryDate && (
                        <span>Expiry: <strong>{formatDisplayDate(parsedCode.expiryDate)}</strong></span>
                      )}
                      {parsedCode.barcode && (
                        <span>Barcode: <strong className="mono">{parsedCode.barcode}</strong></span>
                      )}
                      {parsedCode.batchNumber && (
                        <span>Batch: <strong className="mono">{parsedCode.batchNumber}</strong></span>
                      )}
                      {parsedCode.name && <span>Item: <strong>{parsedCode.name}</strong></span>}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {activeTab === 'barcode' && (
            <div className="barcode-section">
              <BarcodeAndOcrScanner
                mode="barcode"
                onBarcodeDetected={handleBarcodeScanOrInput}
                onOcrExtracted={() => undefined}
              />
              <div className="inline-input-row barcode-manual-row">
                <input
                  id="manual-barcode-input"
                  type="text"
                  className="text-input mono"
                  placeholder="Or type EAN-13 / UPC barcode number (e.g. 8901262010016)"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                />
                <button
                  id="btn-lookup-barcode"
                  type="button"
                  className="btn btn-secondary"
                  disabled={!barcode.trim() || lookupLoading}
                  onClick={() => lookupBarcodeProduct(barcode)}
                >
                  {lookupLoading ? <Loader2 size={15} className="spin" /> : <Search size={15} />}
                  Lookup
                </button>
              </div>
              {lookupNotice && <p className="lookup-notice">{lookupNotice}</p>}
            </div>
          )}

          {activeTab === 'ocr' && (
            <div className="barcode-section">
              <BarcodeAndOcrScanner
                mode="ocr"
                onBarcodeDetected={() => undefined}
                onOcrExtracted={(res) => {
                  setRawCode(res.rawText.slice(0, 180));
                  if (res.expiryDate) setExpiryDate(res.expiryDate);
                  if (res.mfgDate) setMfgDate(res.mfgDate);
                  if (res.batchNumber) setBatchNumber(res.batchNumber);
                }}
              />
            </div>
          )}

          <form id="add-item-form" onSubmit={handleSubmit} className="item-form">
            <div className="form-grid-2">
              <div className="form-field">
                <label htmlFor="item-name-input" className="field-label">
                  Product / Document Name *
                </label>
                <input
                  id="item-name-input"
                  type="text"
                  required
                  className="text-input"
                  placeholder="e.g. Amul Gold Milk 1L or Dolo-650"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label htmlFor="item-brand-input" className="field-label">
                  Brand / Issuer
                </label>
                <input
                  id="item-brand-input"
                  type="text"
                  className="text-input"
                  placeholder="e.g. Amul, Cipla, Minimalist"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                />
              </div>
            </div>

            <div className="form-field">
              <span className="field-label">Category</span>
              <div className="category-pills">
                {(Object.keys(CATEGORY_META) as CategoryId[]).map((catKey) => (
                  <button
                    key={catKey}
                    type="button"
                    className={`pill-select ${category === catKey ? 'active' : ''}`}
                    onClick={() => {
                      setCategory(catKey);
                      if (!editingItem) {
                        setUnit(CATEGORY_META[catKey].defaultUnit);
                      }
                    }}
                  >
                    {CATEGORY_META[catKey].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-field">
              <div className="label-row">
                <label htmlFor="item-expiry-input" className="field-label">
                  Expiry Date *
                </label>
                <div className="date-preset-row">
                  {[
                    { label: '+3d', fn: () => addDaysIso(3) },
                    { label: '+7d', fn: () => addDaysIso(7) },
                    { label: '+15d', fn: () => addDaysIso(15) },
                    { label: '+1m', fn: () => addMonthsIso(1) },
                    { label: '+3m', fn: () => addMonthsIso(3) },
                    { label: '+6m', fn: () => addMonthsIso(6) },
                    { label: '+1y', fn: () => addMonthsIso(12) },
                  ].map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      className="chip-btn"
                      onClick={() => setExpiryDate(p.fn())}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="form-grid-2">
                <input
                  id="item-expiry-input"
                  type="date"
                  required
                  className="text-input"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
                <input
                  id="item-mfg-input"
                  type="date"
                  aria-label="Manufacture or open date (optional)"
                  className="text-input"
                  max={todayIso()}
                  value={mfgDate}
                  onChange={(e) => setMfgDate(e.target.value)}
                  title="Optional Manufacture / Open Date"
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="form-field">
                <label htmlFor="item-qty-input" className="field-label">
                  Quantity *
                </label>
                <input
                  id="item-qty-input"
                  type="number"
                  min="0.1"
                  step="any"
                  required
                  className="text-input"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="item-unit-input" className="field-label">
                  Unit
                </label>
                <input
                  id="item-unit-input"
                  type="text"
                  className="text-input"
                  placeholder="packs / strips / pcs"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="item-price-input" className="field-label">
                  Value / MRP per Unit ({currency})
                </label>
                <input
                  id="item-price-input"
                  type="number"
                  min="0"
                  step="any"
                  className="text-input"
                  placeholder="0"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid-3">
              <div className="form-field">
                <label htmlFor="item-location-input" className="field-label">
                  {workspaceMode === 'business' ? 'Aisle / Rack / Cold Room' : 'Storage Location'}
                </label>
                <input
                  id="item-location-input"
                  type="text"
                  className="text-input"
                  placeholder={workspaceMode === 'business' ? 'Rack B2' : 'Fridge / Cabinet'}
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="item-batch-input" className="field-label">
                  Batch / Lot Code
                </label>
                <input
                  id="item-batch-input"
                  type="text"
                  className="text-input mono"
                  placeholder="Optional batch #"
                  value={batchNumber}
                  onChange={(e) => setBatchNumber(e.target.value)}
                />
              </div>
              <div className="form-field">
                <label htmlFor="item-supplier-input" className="field-label">
                  {workspaceMode === 'business' ? 'Distributor / Supplier' : 'Store / Source'}
                </label>
                <input
                  id="item-supplier-input"
                  type="text"
                  className="text-input"
                  placeholder="Optional source"
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                />
              </div>
            </div>

            <div className="form-field">
              <span className="field-label">Remind Me Before Expiry</span>
              <div className="category-pills">
                {[30, 14, 7, 3, 1, 0].map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`pill-select ${reminderDays.includes(d) ? 'active' : ''}`}
                    onClick={() => toggleReminderDay(d)}
                  >
                    {d === 0 ? 'Same day' : `${d}d before`}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-field">
              <label htmlFor="item-notes-input" className="field-label">
                Notes / Return Cutoff
              </label>
              <input
                id="item-notes-input"
                type="text"
                className="text-input"
                placeholder="e.g. Return to wholesaler 15d prior or discount 30%"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>

            {(barcode.trim() || activeTab === 'barcode') && !editingItem && (
              <label className="checkbox-row" htmlFor="save-sku-checkbox">
                <input
                  id="save-sku-checkbox"
                  type="checkbox"
                  checked={saveAsSku}
                  onChange={(e) => setSaveAsSku(e.target.checked)}
                />
                <span>Save barcode & price to my Quick-Scan SKU Catalog for instant future scans</span>
              </label>
            )}

            {formError && (
              <p className="scanner-error" role="alert">
                {formError}
              </p>
            )}

            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cancel
              </button>
              <button id="btn-submit-item" type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : editingItem ? 'Update Item' : 'Save Expiry Reminder'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
