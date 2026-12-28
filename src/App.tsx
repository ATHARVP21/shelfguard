import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  BadgePercent,
  Barcode,
  Bell,
  Building2,
  CalendarPlus,
  CheckCircle2,
  Code2,
  Download,
  ExternalLink,
  Home,
  Keyboard,
  LogOut,
  MessageCircle,
  PackageCheck,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  CurrencyCode,
  EntryMethod,
  ExpiryItem,
  SkuTemplate,
  SubscriptionAccount,
  UrgencyBucket,
  WorkspaceMode,
  WorkspaceProfile,
  PlanId,
} from './types';
import {
  auth,
  db,
  handleFirestoreError,
  isEmbeddedPreview,
  normalizeLocalhostUrl,
  OperationType,
  signInWithGoogle,
  signOutUser,
} from './lib/firebase';
import {
  daysUntilExpiry,
  formatDaysBadge,
  formatDisplayDate,
  formatMoney,
  getUrgencyBucket,
} from './lib/dateUtils';
import { CATEGORY_META, SHOWCASE_ITEMS } from './lib/plans';
import { buildWhatsAppMessage, downloadIcsReminders } from './lib/exporters';
import { AddItemModal } from './components/AddItemModal';
import { ClearanceModal } from './components/ClearanceModal';
import { PricingAndRevenueView } from './components/PricingAndRevenueView';
import { AlertsCenterView } from './components/AlertsCenterView';
import { SettingsAndComplianceView } from './components/SettingsAndComplianceView';

type ActiveView = 'inventory' | 'alerts' | 'pricing' | 'settings';
type FilterTab = 'all' | UrgencyBucket | 'discounted';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const DEFAULT_WORKSPACE: WorkspaceProfile = {
  id: 'default',
  ownerId: '',
  name: 'My ShelfGuard Vault',
  mode: 'consumer',
  currency: 'INR',
  defaultLeadDays: [30, 7, 3, 1, 0],
  notifyBrowser: false,
  notifyChannelLabel: '',
  createdAt: '',
  updatedAt: '',
};

export function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authFallbackUrl, setAuthFallbackUrl] = useState<string>('');
  const [authNotice, setAuthNotice] = useState<string>('');

  const [activeView, setActiveView] = useState<ActiveView>('inventory');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const [items, setItems] = useState<ExpiryItem[]>([]);
  const [workspaces, setWorkspaces] = useState<WorkspaceProfile[]>([]);
  const [skuCatalog, setSkuCatalog] = useState<SkuTemplate[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionAccount | null>(null);

  const [guestModePreview, setGuestModePreview] = useState<WorkspaceMode>('business');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addMethod, setAddMethod] = useState<EntryMethod>('manual');
  const [editingItem, setEditingItem] = useState<ExpiryItem | null>(null);
  const [clearanceItem, setClearanceItem] = useState<ExpiryItem | null>(null);

  const [deferredInstallPrompt, setDeferredInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [toastMessage, setToastMessage] = useState('');

  useEffect(() => {
    normalizeLocalhostUrl();
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  useEffect(() => {
    let unsubItems: Unsubscribe | null = null;
    let unsubWorkspaces: Unsubscribe | null = null;
    let unsubSkus: Unsubscribe | null = null;
    let unsubSub: Unsubscribe | null = null;

    const cleanupListeners = () => {
      unsubItems?.();
      unsubWorkspaces?.();
      unsubSkus?.();
      unsubSub?.();
      unsubItems = null;
      unsubWorkspaces = null;
      unsubSkus = null;
      unsubSub = null;
    };

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      cleanupListeners();
      setUser(currentUser);
      setAuthReady(true);

      if (!currentUser) {
        setItems([]);
        setWorkspaces([]);
        setSkuCatalog([]);
        setSubscription(null);
        return;
      }

      setAuthNotice('');
      setAuthFallbackUrl('');

      const itemsQ = query(collection(db, 'expiryItems'), where('ownerId', '==', currentUser.uid));
      unsubItems = onSnapshot(
        itemsQ,
        (snap) => {
          const loaded: ExpiryItem[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ExpiryItem, 'id'>),
          }));
          setItems(loaded);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'expiryItems')
      );

      const wsQ = query(collection(db, 'workspaces'), where('ownerId', '==', currentUser.uid));
      unsubWorkspaces = onSnapshot(
        wsQ,
        (snap) => {
          const loaded: WorkspaceProfile[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<WorkspaceProfile, 'id'>),
          }));
          setWorkspaces(loaded);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'workspaces')
      );

      const skuQ = query(collection(db, 'skuCatalog'), where('ownerId', '==', currentUser.uid));
      unsubSkus = onSnapshot(
        skuQ,
        (snap) => {
          const loaded: SkuTemplate[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SkuTemplate, 'id'>),
          }));
          setSkuCatalog(loaded);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'skuCatalog')
      );

      const subQ = query(collection(db, 'subscriptions'), where('ownerId', '==', currentUser.uid));
      unsubSub = onSnapshot(
        subQ,
        (snap) => {
          if (!snap.empty) {
            setSubscription(snap.docs[0].data() as SubscriptionAccount);
          } else {
            currentUser
              .getIdToken()
              .then((token) =>
                fetch('/api/subscription/current', {
                  headers: { Authorization: `Bearer ${token}` },
                })
              )
              .catch(() => undefined);
          }
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'subscriptions')
      );
    });

    return () => {
      cleanupListeners();
      unsubAuth();
    };
  }, []);

  function showToast(msg: string) {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? '' : prev));
    }, 3600);
  }

  async function ensureSignedIn(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    const standalone = window.location.href;
    if (isEmbeddedPreview()) {
      setAuthFallbackUrl(standalone);
      setAuthNotice('Sign in opens in a full browser tab outside embedded previews.');
    }
    try {
      const signed = await signInWithGoogle();
      if (signed) {
        setAuthNotice('');
        setAuthFallbackUrl('');
        return signed;
      }
      return null;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setAuthFallbackUrl(standalone);
        setAuthNotice('Browser blocked the sign-in popup or preview iframe. Open in a full browser tab to sign in.');
      } else {
        setAuthNotice(err instanceof Error ? err.message : 'Unable to complete Google Sign-In.');
      }
      return null;
    }
  }

  const activeWorkspace: WorkspaceProfile = useMemo(() => {
    if (workspaces.length > 0) return workspaces[0];
    return {
      ...DEFAULT_WORKSPACE,
      ownerId: user?.uid || '',
      mode: user ? 'consumer' : guestModePreview,
    };
  }, [workspaces, user, guestModePreview]);

  const displayedItems = useMemo(() => {
    const base = user ? items : SHOWCASE_ITEMS;
    return [...base].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  }, [user, items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayedItems.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (filterTab === 'discounted') {
        if (item.status !== 'discounted') return false;
      } else if (filterTab !== 'all') {
        if (getUrgencyBucket(item) !== filterTab) return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.brand.toLowerCase().includes(q) ||
        item.barcode.toLowerCase().includes(q) ||
        item.batchNumber.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q)
      );
    });
  }, [displayedItems, filterTab, searchQuery, categoryFilter]);

  const stats = useMemo(() => {
    let activeValue = 0;
    let atRiskValue = 0;
    let savedValue = 0;
    let expiredCount = 0;
    let criticalCount = 0;
    let warningCount = 0;

    for (const item of displayedItems) {
      const gross = item.quantity * item.unitPrice;
      const bucket = getUrgencyBucket(item);
      if (item.status === 'consumed' || item.status === 'sold_clearance') {
        savedValue += item.recoveredValue ?? gross;
        continue;
      }
      if (bucket === 'expired') {
        expiredCount += 1;
        continue;
      }
      if (bucket === 'archived') continue;
      activeValue += gross;
      if (bucket === 'critical') {
        criticalCount += 1;
        atRiskValue += gross;
      } else if (bucket === 'warning') {
        warningCount += 1;
        atRiskValue += gross;
      }
    }

    return {
      activeValue,
      atRiskValue,
      savedValue,
      expiredCount,
      criticalCount,
      warningCount,
      urgentCount: expiredCount + criticalCount + warningCount,
    };
  }, [displayedItems]);

  async function ensureWorkspaceDoc(uid: string, modeOverride?: WorkspaceMode): Promise<void> {
    if (workspaces.length > 0) return;
    const wsRef = doc(db, 'workspaces', uid);
    try {
      const existing = await getDoc(wsRef);
      if (existing.exists()) return;
      const now = new Date().toISOString();
      await setDoc(wsRef, {
        ownerId: uid,
        name: modeOverride === 'business' ? 'My Store & Pharmacy' : 'My Home & Pantry',
        mode: modeOverride || activeWorkspace.mode,
        currency: activeWorkspace.currency,
        defaultLeadDays: activeWorkspace.defaultLeadDays,
        notifyBrowser: false,
        notifyChannelLabel: '',
        createdAt: now,
        updatedAt: now,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${uid}`);
    }
  }

  async function handleSaveItem(
    payload: Omit<ExpiryItem, 'id' | 'ownerId' | 'createdAt' | 'updatedAt'>,
    saveAsSku: boolean
  ) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) {
      throw new Error('Sign in with Google to save your expiry items to the cloud.');
    }
    await ensureWorkspaceDoc(activeUser.uid, payload.workspaceMode);

    const itemLimit = subscription?.itemLimit || 25;
    if (!editingItem && items.length >= itemLimit) {
      setActiveView('pricing');
      throw new Error(`Your current plan supports up to ${itemLimit} items. Upgrade in Plans & ROI to add more.`);
    }

    const now = new Date().toISOString();
    if (editingItem && user) {
      const ref = doc(db, 'expiryItems', editingItem.id);
      try {
        await updateDoc(ref, {
          ...payload,
          ownerId: activeUser.uid,
          updatedAt: now,
        });
        showToast(`Updated "${payload.name}"`);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `expiryItems/${editingItem.id}`);
      }
    } else {
      try {
        await addDoc(collection(db, 'expiryItems'), {
          ...payload,
          ownerId: activeUser.uid,
          createdAt: now,
          updatedAt: now,
        });
        showToast(`Saved expiry reminder for "${payload.name}"`);
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'expiryItems');
      }
    }

    if (saveAsSku && (payload.barcode || payload.rawCode)) {
      const codeKey = payload.barcode || payload.rawCode;
      const skuDocId = `${activeUser.uid}_${codeKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`;
      const shelfDays = Math.min(36500, Math.max(1, daysUntilExpiry(payload.expiryDate)));
      try {
        await setDoc(doc(db, 'skuCatalog', skuDocId), {
          ownerId: activeUser.uid,
          code: codeKey.slice(0, 64),
          name: payload.name,
          brand: payload.brand,
          category: payload.category,
          defaultUnit: payload.unit,
          defaultPrice: payload.unitPrice,
          defaultShelfLifeDays: shelfDays,
          defaultLocation: payload.location,
          updatedAt: now,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `skuCatalog/${skuDocId}`);
      }
    }
  }

  async function handleQuickStatus(
    item: ExpiryItem,
    nextStatus: 'consumed' | 'expired_discarded'
  ) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    if (!user || item.ownerId !== activeUser.uid) {
      showToast('Sign in complete! Add items to your own cloud vault to manage status.');
      return;
    }

    const gross = Math.min(100000000, Math.round(item.quantity * item.unitPrice * 100) / 100);
    try {
      await updateDoc(doc(db, 'expiryItems', item.id), {
        status: nextStatus,
        recoveredValue: nextStatus === 'consumed' ? gross : 0,
        updatedAt: new Date().toISOString(),
      });
      showToast(
        nextStatus === 'consumed'
          ? `Logged "${item.name}" as used — ${formatMoney(gross, item.currency)} saved!`
          : `Archived "${item.name}".`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expiryItems/${item.id}`);
    }
  }

  async function handleDeleteItem(item: ExpiryItem) {
    const activeUser = await ensureSignedIn();
    if (!activeUser || !user || item.ownerId !== activeUser.uid) return;
    try {
      await deleteDoc(doc(db, 'expiryItems', item.id));
      showToast(`Removed "${item.name}"`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `expiryItems/${item.id}`);
    }
  }

  async function handleApplyDiscount(item: ExpiryItem, discountPercent: number) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    if (!user || item.ownerId !== activeUser.uid) {
      showToast('Sign in first, then add items to apply live clearance markdowns.');
      return;
    }
    const clearancePrice = Math.max(0, Math.round(item.unitPrice * (1 - discountPercent / 100) * 100) / 100);
    try {
      await updateDoc(doc(db, 'expiryItems', item.id), {
        status: 'discounted',
        discountPercent,
        clearancePrice,
        updatedAt: new Date().toISOString(),
      });
      showToast(`Listed "${item.name}" at ${discountPercent}% off (${formatMoney(clearancePrice, item.currency)}).`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expiryItems/${item.id}`);
    }
  }

  async function handleMarkSoldClearance(item: ExpiryItem, discountPercent: number, soldQty: number) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    if (!user || item.ownerId !== activeUser.uid) {
      showToast('Sign in first to log clearance sales to your ROI ledger.');
      return;
    }
    const clearancePrice = Math.max(0, Math.round(item.unitPrice * (1 - discountPercent / 100) * 100) / 100);
    const recoveredValue = Math.min(100000000, Math.round(clearancePrice * soldQty * 100) / 100);
    try {
      await updateDoc(doc(db, 'expiryItems', item.id), {
        status: 'sold_clearance',
        discountPercent,
        clearancePrice,
        recoveredValue,
        updatedAt: new Date().toISOString(),
      });
      showToast(`Clearance sale logged: ${formatMoney(recoveredValue, item.currency)} recovered!`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `expiryItems/${item.id}`);
    }
  }

  async function handleSaveWorkspace(updates: {
    name: string;
    mode: WorkspaceMode;
    currency: CurrencyCode;
    notifyChannelLabel: string;
  }) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const now = new Date().toISOString();
    const docId = workspaces[0]?.id || activeUser.uid;
    const wsRef = doc(db, 'workspaces', docId);
    try {
      let createdAt = activeWorkspace.createdAt;
      if (!createdAt) {
        const snap = await getDoc(wsRef);
        createdAt = snap.exists() ? String(snap.data().createdAt || now) : now;
      }
      await setDoc(
        wsRef,
        {
          ownerId: activeUser.uid,
          name: updates.name,
          mode: updates.mode,
          currency: updates.currency,
          defaultLeadDays: activeWorkspace.defaultLeadDays,
          notifyBrowser: activeWorkspace.notifyBrowser,
          notifyChannelLabel: updates.notifyChannelLabel,
          createdAt,
          updatedAt: now,
        },
        { merge: true }
      );
      showToast('Workspace preferences saved!');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${docId}`);
    }
  }

  async function handleUpdateLeadDays(days: number[], notifyBrowser: boolean) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const now = new Date().toISOString();
    const docId = workspaces[0]?.id || activeUser.uid;
    const wsRef = doc(db, 'workspaces', docId);
    try {
      let createdAt = activeWorkspace.createdAt;
      if (!createdAt) {
        const snap = await getDoc(wsRef);
        createdAt = snap.exists() ? String(snap.data().createdAt || now) : now;
      }
      await setDoc(
        wsRef,
        {
          ownerId: activeUser.uid,
          name: activeWorkspace.name,
          mode: activeWorkspace.mode,
          currency: activeWorkspace.currency,
          defaultLeadDays: days,
          notifyBrowser,
          notifyChannelLabel: activeWorkspace.notifyChannelLabel,
          createdAt,
          updatedAt: now,
        },
        { merge: true }
      );
      showToast('Alert lead-time preferences updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${docId}`);
    }
  }

  async function handleToggleMode(nextMode: WorkspaceMode) {
    if (!user) {
      setGuestModePreview(nextMode);
      return;
    }
    await handleSaveWorkspace({
      name: activeWorkspace.name,
      mode: nextMode,
      currency: activeWorkspace.currency,
      notifyChannelLabel: activeWorkspace.notifyChannelLabel,
    });
  }

  async function handleSelectPlan(planId: PlanId) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) {
      throw new Error('Sign in with Google first to activate a subscription plan.');
    }
    const token = await activeUser.getIdToken();
    const resp = await fetch('/api/subscription/select', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ planId }),
    });
    if (!resp.ok) {
      const errJson = (await resp.json().catch(() => ({}))) as { error?: string };
      throw new Error(errJson.error || 'Could not update plan.');
    }
    const updated = (await resp.json()) as SubscriptionAccount;
    setSubscription(updated);
    showToast(`Plan updated to ${updated.planId.replace('_', ' ').toUpperCase()}`);
  }

  async function handleDeleteSku(skuId: string) {
    if (!user) return;
    try {
      await deleteDoc(doc(db, 'skuCatalog', skuId));
      showToast('Removed SKU template.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `skuCatalog/${skuId}`);
    }
  }

  function openAddModal(method: EntryMethod) {
    setEditingItem(null);
    setAddMethod(method);
    setAddModalOpen(true);
  }

  async function handleInstallApp() {
    if (deferredInstallPrompt) {
      await deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      setDeferredInstallPrompt(null);
    } else {
      showToast('To install as an app: open your browser menu and tap "Add to Home Screen" or "Install App".');
    }
  }

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div className="app-shell">
      <header className="top-nav">
        <div className="nav-inner">
          <div className="brand-lockup">
            <img src="/icons/icon-192.png" alt="ShelfGuard emblem" className="brand-logo" />
            <div>
              <span className="brand-name">ShelfGuard</span>
              <span className="brand-tag">Expiry & Profit Shield</span>
            </div>
          </div>

          <nav className="desktop-nav" aria-label="Primary navigation">
            <button
              id="nav-inventory"
              type="button"
              className={`nav-link ${activeView === 'inventory' ? 'active' : ''}`}
              onClick={() => setActiveView('inventory')}
            >
              <PackageCheck size={16} />
              Inventory
              {stats.urgentCount > 0 && <span className="nav-count">{stats.urgentCount}</span>}
            </button>
            <button
              id="nav-alerts"
              type="button"
              className={`nav-link ${activeView === 'alerts' ? 'active' : ''}`}
              onClick={() => setActiveView('alerts')}
            >
              <Bell size={16} />
              Alerts
            </button>
            <button
              id="nav-pricing"
              type="button"
              className={`nav-link ${activeView === 'pricing' ? 'active' : ''}`}
              onClick={() => setActiveView('pricing')}
            >
              <TrendingUp size={16} />
              Plans & ROI
            </button>
            <button
              id="nav-settings"
              type="button"
              className={`nav-link ${activeView === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveView('settings')}
            >
              <Settings size={16} />
              Settings
            </button>
          </nav>

          <div className="nav-right">
            <div className="mode-switch" role="group" aria-label="Workspace mode">
              <button
                id="btn-mode-consumer"
                type="button"
                className={`mode-btn ${activeWorkspace.mode === 'consumer' ? 'active' : ''}`}
                onClick={() => handleToggleMode('consumer')}
                title="Home & Personal Mode"
              >
                <Home size={14} />
                Home
              </button>
              <button
                id="btn-mode-business"
                type="button"
                className={`mode-btn ${activeWorkspace.mode === 'business' ? 'active' : ''}`}
                onClick={() => handleToggleMode('business')}
                title="Store, Pharmacy & Cafe B2B Mode"
              >
                <Building2 size={14} />
                Store B2B
              </button>
            </div>

            <button
              id="btn-install-pwa"
              type="button"
              className="btn btn-ghost btn-install"
              onClick={handleInstallApp}
              title="Install Mobile or Desktop App"
            >
              <Smartphone size={15} />
              <span className="hide-sm">Install App</span>
            </button>

            {authReady && !user ? (
              <button
                id="btn-google-signin"
                type="button"
                className="btn btn-primary"
                onClick={() => ensureSignedIn()}
              >
                Sign in with Google
              </button>
            ) : user ? (
              <div className="user-pill">
                <span className="user-name">{user.displayName?.split(' ')[0] || 'Account'}</span>
                <button
                  id="btn-signout"
                  type="button"
                  className="icon-btn"
                  onClick={signOutUser}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={15} />
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      {(authNotice || authFallbackUrl) && (
        <div className="auth-alert-bar" role="alert">
          <span>{authNotice}</span>
          {authFallbackUrl && (
            <a
              href={authFallbackUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-primary btn-sm"
            >
              <ExternalLink size={14} />
              Open in Browser to Sign In
            </a>
          )}
        </div>
      )}

      {toastMessage && (
        <div className="toast-banner" role="status">
          <CheckCircle2 size={16} />
          <span>{toastMessage}</span>
        </div>
      )}

      <main className="main-container">
        {activeView === 'inventory' && (
          <>
            <section className="hero-strip">
              <div className="hero-copy">
                <span className="eyebrow">
                  {activeWorkspace.mode === 'business'
                    ? 'Retail, Pharmacy & Cafe Inventory Protection'
                    : 'Smart Pantry, Medicine & Document Vault'}
                </span>
                <h1>Never Lose Money or Freshness to an Expiry Date Again.</h1>
                <p>
                  Log expiry dates in seconds via <strong>Manual Entry</strong>,{' '}
                  <strong>Smart Code (GS1 / SKU / QR / PAO)</strong>, <strong>Live Barcode Scan</strong>, or{' '}
                  <strong>Printed Label Photo OCR</strong> — then turn near-expiry stock into instant cash deals.
                </p>

                <div className="quick-add-bar">
                  <button
                    id="btn-quick-manual"
                    type="button"
                    className="btn btn-primary"
                    onClick={() => openAddModal('manual')}
                  >
                    <Keyboard size={16} />
                    Add Manual
                  </button>
                  <button
                    id="btn-quick-code"
                    type="button"
                    className="btn btn-accent"
                    onClick={() => openAddModal('code')}
                  >
                    <Code2 size={16} />
                    Add by Code
                  </button>
                  <button
                    id="btn-quick-barcode"
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => openAddModal('barcode')}
                  >
                    <Barcode size={16} />
                    Scan Barcode
                  </button>
                  <button
                    id="btn-quick-ocr"
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => openAddModal('ocr')}
                  >
                    <Sparkles size={16} />
                    Photo Date OCR
                  </button>
                </div>
              </div>

              <div className="kpi-grid">
                <div className="kpi-card">
                  <span className="kpi-label">Active Protected Value</span>
                  <strong className="kpi-value">
                    {formatMoney(stats.activeValue, activeWorkspace.currency)}
                  </strong>
                  <span className="kpi-meta">{displayedItems.length} tracked entries</span>
                </div>
                <div className="kpi-card kpi-warning">
                  <span className="kpi-label">At-Risk Value (≤14 Days)</span>
                  <strong className="kpi-value text-amber">
                    {formatMoney(stats.atRiskValue, activeWorkspace.currency)}
                  </strong>
                  <span className="kpi-meta">
                    {stats.criticalCount} critical • {stats.warningCount} warning
                  </span>
                </div>
                <div className="kpi-card kpi-saved">
                  <span className="kpi-label">Money Saved / Recovered</span>
                  <strong className="kpi-value text-emerald">
                    {formatMoney(stats.savedValue, activeWorkspace.currency)}
                  </strong>
                  <span className="kpi-meta">Used or sold on clearance</span>
                </div>
                <div className="kpi-card">
                  <span className="kpi-label">Expired Alerts</span>
                  <strong className="kpi-value text-crimson">{stats.expiredCount}</strong>
                  <span className="kpi-meta">Requires immediate clearance</span>
                </div>
              </div>
            </section>

            {!user && authReady && (
              <div className="showcase-banner">
                <div>
                  <strong>Interactive Sample Vault Active</strong>
                  <p>
                    Explore live demo items, test the Code Parser, Barcode Lookup, and Clearance Tags below.
                    {isEmbeddedPreview() ? (
                      <>
                        {' '}
                        <a href={standaloneUrl} target="_blank" rel="noopener noreferrer">
                          Open in Browser to Sign In
                        </a>{' '}
                        to save your personal or store inventory.
                      </>
                    ) : (
                      ' Sign in with Google anytime to save your personal or store inventory across devices.'
                    )}
                  </p>
                </div>
                <button
                  id="btn-banner-signin"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => ensureSignedIn()}
                >
                  Save My Own Items
                </button>
              </div>
            )}

            <section className="inventory-toolbar">
              <div className="filter-tabs" role="tablist" aria-label="Expiry urgency filter">
                {(
                  [
                    { key: 'all', label: 'All (FEFO)' },
                    { key: 'expired', label: `Expired (${stats.expiredCount})` },
                    { key: 'critical', label: `Critical ≤3d (${stats.criticalCount})` },
                    { key: 'warning', label: `Soon ≤14d (${stats.warningCount})` },
                    { key: 'discounted', label: 'On Clearance' },
                    { key: 'safe', label: 'Safe' },
                    { key: 'archived', label: 'Saved / Used' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={filterTab === t.key}
                    className={`filter-pill ${filterTab === t.key ? 'active' : ''}`}
                    onClick={() => setFilterTab(t.key)}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="search-filter-row">
                <div className="search-box">
                  <Search size={16} />
                  <input
                    id="inventory-search-input"
                    type="search"
                    placeholder="Search item, barcode, batch, or shelf..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
                <select
                  id="inventory-category-select"
                  aria-label="Filter by category"
                  className="category-select"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="all">All Categories</option>
                  {Object.entries(CATEGORY_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
            </section>

            <section className="inventory-list" aria-label="Tracked expiry inventory">
              {filteredItems.length === 0 ? (
                <div className="empty-vault-card">
                  <ShieldCheck size={36} />
                  <h2>No items match this filter yet</h2>
                  <p>Add an item manually, paste a GS1/SKU code, or scan a barcode to start protecting stock.</p>
                  <div className="quick-add-bar">
                    <button type="button" className="btn btn-primary" onClick={() => openAddModal('manual')}>
                      <Plus size={16} /> Add First Item
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={() => openAddModal('barcode')}>
                      <Barcode size={16} /> Scan Barcode
                    </button>
                  </div>
                </div>
              ) : (
                filteredItems.map((item) => {
                  const bucket = getUrgencyBucket(item);
                  const totalVal = item.quantity * item.unitPrice;
                  const waUrl = `https://wa.me/?text=${encodeURIComponent(buildWhatsAppMessage(item))}`;
                  return (
                    <article key={item.id} className={`item-card status-${bucket}`}>
                      <div className="item-card-main">
                        <div className="item-title-block">
                          <div className="item-badges-row">
                            <span
                              className={`urgency-badge badge-${
                                item.status === 'consumed' || item.status === 'sold_clearance'
                                  ? 'saved'
                                  : bucket
                              }`}
                            >
                              {item.status === 'consumed'
                                ? 'Used in Time'
                                : item.status === 'sold_clearance'
                                  ? 'Cleared & Recovered'
                                  : item.status === 'expired_discarded'
                                    ? 'Archived Expired'
                                    : formatDaysBadge(item.expiryDate)}
                            </span>
                            <span className="method-badge">{item.entryMethod.toUpperCase()}</span>
                            <span className="cat-badge">{CATEGORY_META[item.category]?.label || item.category}</span>
                            {item.status === 'discounted' && item.discountPercent && (
                              <span className="discount-badge">{item.discountPercent}% OFF CLEARANCE</span>
                            )}
                          </div>

                          <h3>{item.name}</h3>

                          <div className="item-meta-line">
                            <span>
                              Expires: <strong>{formatDisplayDate(item.expiryDate)}</strong>
                            </span>
                            <span>
                              Qty: <strong>{item.quantity} {item.unit}</strong>
                            </span>
                            <span>
                              Value:{' '}
                              <strong>
                                {item.status === 'discounted' && item.clearancePrice !== undefined
                                  ? `${formatMoney(item.clearancePrice * item.quantity, item.currency)} (was ${formatMoney(totalVal, item.currency)})`
                                  : formatMoney(totalVal, item.currency)}
                              </strong>
                            </span>
                            {item.location && <span>Shelf: {item.location}</span>}
                            {item.batchNumber && <span className="mono">Batch: {item.batchNumber}</span>}
                            {item.barcode && <span className="mono">#{item.barcode}</span>}
                          </div>

                          {item.notes && <p className="item-notes">{item.notes}</p>}
                        </div>

                        <div className="item-actions-col">
                          {bucket !== 'archived' && (
                            <>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => handleQuickStatus(item, 'consumed')}
                                title="Mark as used/sold at full value"
                              >
                                <CheckCircle2 size={14} />
                                Mark Used
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-accent"
                                onClick={() => setClearanceItem(item)}
                                title="Create clearance markdown & WhatsApp deal"
                              >
                                <BadgePercent size={14} />
                                Clearance
                              </button>
                            </>
                          )}

                          <button
                            type="button"
                            className="icon-btn"
                            title="Add reminder to Calendar (.ics)"
                            aria-label={`Download calendar alert for ${item.name}`}
                            onClick={() =>
                              downloadIcsReminders([item]).then(() =>
                                showToast(`Calendar reminder downloaded for ${item.name}`)
                              )
                            }
                          >
                            <CalendarPlus size={15} />
                          </button>

                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="icon-btn"
                            title="Send WhatsApp Alert or Deal"
                            aria-label={`Share ${item.name} on WhatsApp`}
                          >
                            <MessageCircle size={15} />
                          </a>

                          {user && item.ownerId === user.uid && (
                            <>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Edit item"
                                aria-label={`Edit ${item.name}`}
                                onClick={() => {
                                  setEditingItem(item);
                                  setAddMethod(item.entryMethod);
                                  setAddModalOpen(true);
                                }}
                              >
                                <Pencil size={15} />
                              </button>
                              {bucket === 'expired' && (
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="Archive expired item"
                                  aria-label={`Archive expired ${item.name}`}
                                  onClick={() => handleQuickStatus(item, 'expired_discarded')}
                                >
                                  <AlertTriangle size={15} />
                                </button>
                              )}
                              <button
                                type="button"
                                className="icon-btn danger"
                                title="Delete item"
                                aria-label={`Delete ${item.name}`}
                                onClick={() => handleDeleteItem(item)}
                              >
                                <Trash2 size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
            </section>
          </>
        )}

        {activeView === 'alerts' && (
          <AlertsCenterView
            items={displayedItems}
            defaultLeadDays={activeWorkspace.defaultLeadDays}
            notifyBrowser={activeWorkspace.notifyBrowser}
            onUpdateLeadDays={handleUpdateLeadDays}
          />
        )}

        {activeView === 'pricing' && (
          <PricingAndRevenueView
            currency={activeWorkspace.currency}
            subscription={subscription}
            onSelectPlan={handleSelectPlan}
          />
        )}

        {activeView === 'settings' && (
          <SettingsAndComplianceView
            workspace={activeWorkspace}
            items={displayedItems}
            skuCatalog={skuCatalog}
            isSignedIn={Boolean(user)}
            onSaveWorkspace={handleSaveWorkspace}
            onDeleteSku={handleDeleteSku}
            onRequireSignIn={async () => {
              await ensureSignedIn();
            }}
          />
        )}
      </main>

      <footer className="site-footer">
        <div className="footer-inner">
          <p>
            <strong>ShelfGuard</strong> — Smart Expiry Reminder App & Store Loss-Recovery Platform
          </p>
          <div className="footer-links">
            <button type="button" className="footer-link-btn" onClick={() => setActiveView('pricing')}>
              Plans & ROI Calculator
            </button>
            <button type="button" className="footer-link-btn" onClick={() => setActiveView('alerts')}>
              Calendar (.ics) & Push Alerts
            </button>
            <button type="button" className="footer-link-btn" onClick={handleInstallApp}>
              <Download size={14} /> Install PWA App
            </button>
          </div>
        </div>
      </footer>

      <nav className="mobile-bottom-nav" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-tab ${activeView === 'inventory' ? 'active' : ''}`}
          onClick={() => setActiveView('inventory')}
        >
          <PackageCheck size={18} />
          <span>Vault</span>
        </button>
        <button
          type="button"
          className={`mobile-tab ${activeView === 'alerts' ? 'active' : ''}`}
          onClick={() => setActiveView('alerts')}
        >
          <Bell size={18} />
          <span>Alerts</span>
        </button>
        <button
          id="mobile-fab-add"
          type="button"
          className="mobile-fab"
          onClick={() => openAddModal('barcode')}
          aria-label="Scan or add expiry item"
        >
          <Plus size={22} />
        </button>
        <button
          type="button"
          className={`mobile-tab ${activeView === 'pricing' ? 'active' : ''}`}
          onClick={() => setActiveView('pricing')}
        >
          <TrendingUp size={18} />
          <span>Plans</span>
        </button>
        <button
          type="button"
          className={`mobile-tab ${activeView === 'settings' ? 'active' : ''}`}
          onClick={() => setActiveView('settings')}
        >
          <Settings size={18} />
          <span>More</span>
        </button>
      </nav>

      <AddItemModal
        isOpen={addModalOpen}
        initialMethod={addMethod}
        editingItem={editingItem}
        workspaceMode={activeWorkspace.mode}
        currency={activeWorkspace.currency}
        defaultLeadDays={activeWorkspace.defaultLeadDays}
        skuCatalog={skuCatalog}
        onClose={() => setAddModalOpen(false)}
        onSave={handleSaveItem}
      />

      <ClearanceModal
        item={clearanceItem}
        onClose={() => setClearanceItem(null)}
        onApplyDiscount={handleApplyDiscount}
        onMarkSoldClearance={handleMarkSoldClearance}
      />
    </div>
  );
}

export default App;
