import { useState } from 'react';
import { Bell, CalendarPlus, Check, Copy, Send } from 'lucide-react';
import type { ExpiryItem } from '../types';
import { daysUntilExpiry, formatDaysBadge, formatDisplayDate, formatMoney } from '../lib/dateUtils';
import { downloadIcsReminders } from '../lib/exporters';

interface AlertsCenterViewProps {
  items: ExpiryItem[];
  defaultLeadDays: number[];
  notifyBrowser: boolean;
  onUpdateLeadDays: (days: number[], notifyBrowser: boolean) => Promise<void>;
}

export function AlertsCenterView({
  items,
  defaultLeadDays,
  notifyBrowser,
  onUpdateLeadDays,
}: AlertsCenterViewProps) {
  const [permState, setPermState] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const [digestCopied, setDigestCopied] = useState(false);
  const [icsBusy, setIcsBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const activeItems = items
    .filter((i) => i.status === 'active' || i.status === 'discounted')
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const urgentItems = activeItems.filter((i) => daysUntilExpiry(i.expiryDate) <= 14);

  async function requestPushPermission() {
    if (typeof Notification === 'undefined') {
      setNotice('Browser notifications are unavailable in this browser. Use Calendar (.ics) reminders below.');
      return;
    }
    const result = await Notification.requestPermission();
    setPermState(result);
    if (result === 'granted') {
      await onUpdateLeadDays(defaultLeadDays, true);
      new Notification('ShelfGuard Alerts Enabled', {
        body: `Monitoring ${activeItems.length} active item(s). You will receive expiry alerts before deadlines.`,
        icon: '/icons/icon-192.png',
      });
      setNotice('Browser alerts enabled and test notification sent!');
    } else {
      setNotice('Notification permission declined. You can still sync reminders to Google/Apple Calendar via .ics.');
    }
  }

  async function handleSendTestDigest() {
    const top = urgentItems.slice(0, 3);
    const body = top.length
      ? top.map((i) => `${i.name} (${formatDaysBadge(i.expiryDate)})`).join(' • ')
      : 'All tracked inventory is safe right now!';

    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification('ShelfGuard Daily Expiry Digest', {
        body,
        icon: '/icons/icon-192.png',
      });
      setNotice('Sent live browser notification preview!');
    } else {
      await requestPushPermission();
    }
  }

  function buildDailyDigestText(): string {
    const lines = [
      `ShelfGuard Expiry Digest (${new Date().toLocaleDateString('en-IN')})`,
      `Urgent items needing action in <= 14 days: ${urgentItems.length}`,
      '',
      ...urgentItems.slice(0, 20).map(
        (i, idx) =>
          `${idx + 1}. ${i.name} — ${formatDaysBadge(i.expiryDate)} (${formatDisplayDate(i.expiryDate)}) • ${i.quantity} ${i.unit} (${formatMoney(i.quantity * i.unitPrice, i.currency)})`
      ),
    ];
    return lines.join('\n');
  }

  async function copyDigest() {
    await navigator.clipboard.writeText(buildDailyDigestText());
    setDigestCopied(true);
    setTimeout(() => setDigestCopied(false), 2000);
  }

  async function handleDownloadAllIcs() {
    if (!activeItems.length) {
      setNotice('Add at least one active item first to export calendar alerts.');
      return;
    }
    setIcsBusy(true);
    try {
      await downloadIcsReminders(activeItems);
      setNotice(`Downloaded .ics reminder file for ${activeItems.length} item(s). Open it to add to Google or Apple Calendar!`);
    } catch {
      setNotice('Could not generate calendar file.');
    } finally {
      setIcsBusy(false);
    }
  }

  async function toggleDefaultDay(d: number) {
    const next = defaultLeadDays.includes(d)
      ? defaultLeadDays.filter((x) => x !== d)
      : [...defaultLeadDays, d].sort((a, b) => b - a);
    if (!next.length) return;
    await onUpdateLeadDays(next, notifyBrowser);
  }

  return (
    <section className="view-section">
      <div className="section-heading-row">
        <div>
          <h1>Expiry Alerts & Reminder Automation</h1>
          <p className="section-sub">
            Get notified days before anything expires via Browser Push, Calendar Alarms (.ics), or WhatsApp Digest.
          </p>
        </div>
        <div className="header-actions-row">
          <button
            id="btn-download-all-ics"
            type="button"
            className="btn btn-primary"
            disabled={icsBusy}
            onClick={handleDownloadAllIcs}
          >
            <CalendarPlus size={16} />
            {icsBusy ? 'Exporting...' : 'Sync All to Calendar (.ics)'}
          </button>
          <button id="btn-copy-digest" type="button" className="btn btn-secondary" onClick={copyDigest}>
            {digestCopied ? <Check size={16} /> : <Copy size={16} />}
            {digestCopied ? 'Digest Copied' : 'Copy WhatsApp Digest'}
          </button>
        </div>
      </div>

      {notice && <div className="inline-banner-success">{notice}</div>}

      <div className="alerts-grid">
        <div className="panel-card">
          <h3>Notification Channels</h3>
          <p className="panel-desc">
            Permission status: <strong className="mono">{permState}</strong>
          </p>
          <div className="stack-actions">
            <button
              id="btn-enable-browser-push"
              type="button"
              className="btn btn-primary"
              onClick={requestPushPermission}
            >
              <Bell size={16} />
              {permState === 'granted' ? 'Browser Alerts Active' : 'Enable Browser Push Alerts'}
            </button>
            <button
              id="btn-test-notification"
              type="button"
              className="btn btn-secondary"
              onClick={handleSendTestDigest}
            >
              <Send size={16} />
              Send Test Notification Now
            </button>
          </div>

          <div className="lead-days-block">
            <span className="field-label">Default Lead Days for New Items</span>
            <div className="category-pills">
              {[30, 14, 7, 3, 1, 0].map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`pill-select ${defaultLeadDays.includes(d) ? 'active' : ''}`}
                  onClick={() => toggleDefaultDay(d)}
                >
                  {d === 0 ? 'Same day' : `${d}d before`}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="panel-card">
          <h3>Immediate Attention Queue ({urgentItems.length})</h3>
          {urgentItems.length === 0 ? (
            <p className="empty-hint">No items expiring within the next 14 days. You are ahead of schedule!</p>
          ) : (
            <ul className="alert-queue-list">
              {urgentItems.slice(0, 10).map((item) => {
                const days = daysUntilExpiry(item.expiryDate);
                return (
                  <li key={item.id} className="alert-queue-row">
                    <div>
                      <strong>{item.name}</strong>
                      <p>
                        {item.location || 'Inventory'} • {item.quantity} {item.unit} •{' '}
                        {formatMoney(item.quantity * item.unitPrice, item.currency)}
                      </p>
                    </div>
                    <span
                      className={`urgency-badge ${
                        days < 0 ? 'badge-expired' : days <= 3 ? 'badge-critical' : 'badge-warning'
                      }`}
                    >
                      {formatDaysBadge(item.expiryDate)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
