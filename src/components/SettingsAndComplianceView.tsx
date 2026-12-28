import { useState } from 'react';
import { Building2, Download, FileSpreadsheet, Home, ShieldCheck, Trash2 } from 'lucide-react';
import type { CurrencyCode, ExpiryItem, SkuTemplate, WorkspaceMode, WorkspaceProfile } from '../types';
import { formatMoney } from '../lib/dateUtils';
import { exportItemsCsv } from '../lib/exporters';
import { auth } from '../lib/firebase';

interface SettingsAndComplianceViewProps {
  workspace: WorkspaceProfile;
  items: ExpiryItem[];
  skuCatalog: SkuTemplate[];
  isSignedIn: boolean;
  onSaveWorkspace: (updates: {
    name: string;
    mode: WorkspaceMode;
    currency: CurrencyCode;
    notifyChannelLabel: string;
  }) => Promise<void>;
  onDeleteSku: (skuId: string) => Promise<void>;
  onRequireSignIn: () => Promise<void>;
}

interface AuditReportData {
  generatedAt: string;
  totalItems: number;
  activeValue: number;
  atRiskValue: number;
  recoveredValue: number;
  expiredLoss: number;
}

export function SettingsAndComplianceView({
  workspace,
  items,
  skuCatalog,
  isSignedIn,
  onSaveWorkspace,
  onDeleteSku,
  onRequireSignIn,
}: SettingsAndComplianceViewProps) {
  const [name, setName] = useState(workspace.name);
  const [mode, setMode] = useState<WorkspaceMode>(workspace.mode);
  const [currency, setCurrency] = useState<CurrencyCode>(workspace.currency);
  const [notifyChannelLabel, setNotifyChannelLabel] = useState(workspace.notifyChannelLabel || '');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [auditReport, setAuditReport] = useState<AuditReportData | null>(null);
  const [auditBusy, setAuditBusy] = useState(false);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSavedNotice('');
    try {
      await onSaveWorkspace({
        name: name.trim() || 'My ShelfGuard Vault',
        mode,
        currency,
        notifyChannelLabel: notifyChannelLabel.trim(),
      });
      setSavedNotice('Workspace settings saved to cloud.');
    } finally {
      setSaving(false);
    }
  }

  async function handleRunAuditReport() {
    if (!isSignedIn || !auth.currentUser) {
      await onRequireSignIn();
      return;
    }
    setAuditBusy(true);
    try {
      const token = await auth.currentUser.getIdToken();
      const resp = await fetch('/api/audit-report', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (resp.ok) {
        const data = (await resp.json()) as AuditReportData;
        setAuditReport(data);
      }
    } finally {
      setAuditBusy(false);
    }
  }

  return (
    <section className="view-section">
      <div className="section-heading-row">
        <div>
          <h1>Workspace Settings, SKU Catalog & Compliance</h1>
          <p className="section-sub">
            Switch between Household & Retail Store mode, manage saved barcode templates, and export audit reports.
          </p>
        </div>
      </div>

      {savedNotice && <div className="inline-banner-success">{savedNotice}</div>}

      <div className="alerts-grid">
        <form onSubmit={handleSave} className="panel-card">
          <h3>Workspace Configuration</h3>
          <div className="form-field">
            <label htmlFor="ws-name-input" className="field-label">
              Home / Store Name
            </label>
            <input
              id="ws-name-input"
              type="text"
              className="text-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="form-field">
            <span className="field-label">Operating Mode</span>
            <div className="mode-cards-row">
              <button
                id="btn-ws-mode-consumer"
                type="button"
                className={`mode-select-card ${mode === 'consumer' ? 'active' : ''}`}
                onClick={() => setMode('consumer')}
              >
                <Home size={18} />
                <div>
                  <strong>Personal / Household</strong>
                  <span>Groceries, medicines, skincare & warranties</span>
                </div>
              </button>
              <button
                id="btn-ws-mode-business"
                type="button"
                className={`mode-select-card ${mode === 'business' ? 'active' : ''}`}
                onClick={() => setMode('business')}
              >
                <Building2 size={18} />
                <div>
                  <strong>Business / Store B2B</strong>
                  <span>Batch/Lot, supplier, FEFO & clearance tags</span>
                </div>
              </button>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="form-field">
              <label htmlFor="ws-currency-select" className="field-label">
                Currency
              </label>
              <select
                id="ws-currency-select"
                className="text-input"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
              >
                <option value="INR">INR (₹ Indian Rupee)</option>
                <option value="USD">USD ($ US Dollar)</option>
                <option value="EUR">EUR (€ Euro)</option>
                <option value="GBP">GBP (£ British Pound)</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ws-contact-input" className="field-label">
                Team / Alert Contact Note
              </label>
              <input
                id="ws-contact-input"
                type="text"
                className="text-input"
                placeholder="e.g. Store Manager WhatsApp or Email"
                value={notifyChannelLabel}
                onChange={(e) => setNotifyChannelLabel(e.target.value)}
              />
            </div>
          </div>

          <button id="btn-save-workspace" type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save Workspace Settings'}
          </button>
        </form>

        <div className="panel-card">
          <h3>Exports & Server-Verified Audit Report</h3>
          <p className="panel-desc">
            Download spreadsheet records for GST / stock audits or generate a verified inventory valuation snapshot.
          </p>
          <div className="stack-actions">
            <button
              id="btn-export-csv"
              type="button"
              className="btn btn-secondary"
              onClick={() => exportItemsCsv(items)}
            >
              <FileSpreadsheet size={16} />
              Export Inventory CSV ({items.length} items)
            </button>
            <button
              id="btn-run-audit"
              type="button"
              className="btn btn-primary"
              disabled={auditBusy}
              onClick={handleRunAuditReport}
            >
              <ShieldCheck size={16} />
              {auditBusy ? 'Verifying...' : 'Generate Verified Valuation Audit'}
            </button>
          </div>

          {auditReport && (
            <div className="audit-summary-box">
              <div className="audit-row">
                <span>Total Tracked Items</span>
                <strong>{auditReport.totalItems}</strong>
              </div>
              <div className="audit-row">
                <span>Active Stock Value</span>
                <strong>{formatMoney(auditReport.activeValue, currency)}</strong>
              </div>
              <div className="audit-row">
                <span>At-Risk (Next 14 Days)</span>
                <strong className="text-amber">{formatMoney(auditReport.atRiskValue, currency)}</strong>
              </div>
              <div className="audit-row">
                <span>Value Saved / Recovered</span>
                <strong className="text-emerald">{formatMoney(auditReport.recoveredValue, currency)}</strong>
              </div>
              <div className="audit-row">
                <span>Expired Write-Off Loss</span>
                <strong className="text-crimson">{formatMoney(auditReport.expiredLoss, currency)}</strong>
              </div>
            </div>
          )}

          <div className="sku-catalog-section">
            <div className="label-row">
              <h4>Saved Quick-Scan SKU Catalog ({skuCatalog.length})</h4>
              <Download size={15} />
            </div>
            {skuCatalog.length === 0 ? (
              <p className="empty-hint">
                Scan a barcode and check "Save to Quick-Scan SKU Catalog" to build your instant repeat lookup list.
              </p>
            ) : (
              <ul className="sku-list">
                {skuCatalog.map((sku) => (
                  <li key={sku.id} className="sku-row">
                    <div>
                      <strong>{sku.name}</strong>
                      <span className="mono">
                        {sku.code} • {formatMoney(sku.defaultPrice, currency)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Delete SKU ${sku.name}`}
                      onClick={() => onDeleteSku(sku.id)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
