import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8'));

const adminApp = getApps().length
  ? getApps()[0]
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminAuth = getAuth(adminApp);
const adminDb = getFirestore(adminApp, firebaseConfig.firestoreDatabaseId);

const app = express();
app.use(express.json({ limit: '1mb' }));

const KNOWN_BARCODES = {
  '8901262010016': {
    name: 'Amul Gold Full Cream Milk 1L',
    brand: 'Amul',
    category: 'dairy',
    defaultUnit: 'packs',
    defaultShelfLifeDays: 4,
    defaultPrice: 68,
  },
  '8901058000290': {
    name: 'Maggi 2-Minute Masala Noodles 280g',
    brand: 'Nestle',
    category: 'groceries',
    defaultUnit: 'packs',
    defaultShelfLifeDays: 270,
    defaultPrice: 60,
  },
  '8901719110016': {
    name: 'Parle-G Original Gluco Biscuits 800g',
    brand: 'Parle',
    category: 'groceries',
    defaultUnit: 'packs',
    defaultShelfLifeDays: 180,
    defaultPrice: 90,
  },
  '8901396114208': {
    name: 'Dettol Antiseptic Liquid 550ml',
    brand: 'Dettol',
    category: 'medicine',
    defaultUnit: 'bottles',
    defaultShelfLifeDays: 730,
    defaultPrice: 215,
  },
  '8906000012345': {
    name: 'Dolo-650 Paracetamol Strip (15 Tabs)',
    brand: 'Micro Labs',
    category: 'medicine',
    defaultUnit: 'strips',
    defaultShelfLifeDays: 730,
    defaultPrice: 34,
  },
  '8901063142015': {
    name: 'Britannia Good Day Cashew Cookies',
    brand: 'Britannia',
    category: 'groceries',
    defaultUnit: 'packs',
    defaultShelfLifeDays: 180,
    defaultPrice: 40,
  },
  '8904043901015': {
    name: 'Tata Salt Vacuum Evaporated 1kg',
    brand: 'Tata Consumer',
    category: 'groceries',
    defaultUnit: 'packs',
    defaultShelfLifeDays: 730,
    defaultPrice: 28,
  },
  '8901207011234': {
    name: 'Dabur 100% Pure Honey 500g',
    brand: 'Dabur',
    category: 'groceries',
    defaultUnit: 'jars',
    defaultShelfLifeDays: 540,
    defaultPrice: 235,
  },
  '4005808123452': {
    name: 'Nivea Soft Light Moisturizer 200ml',
    brand: 'Nivea',
    category: 'cosmetics',
    defaultUnit: 'jars',
    defaultShelfLifeDays: 900,
    defaultPrice: 299,
  },
  '5449000000996': {
    name: 'Coca-Cola Original Can 330ml',
    brand: 'Coca-Cola',
    category: 'beverages',
    defaultUnit: 'cans',
    defaultShelfLifeDays: 180,
    defaultPrice: 40,
  },
};

const PLAN_CATALOG = {
  free: {
    planId: 'free',
    billingCycle: 'free',
    priceInr: 0,
    itemLimit: 25,
  },
  pro_monthly: {
    planId: 'pro_monthly',
    billingCycle: 'monthly',
    priceInr: 149,
    itemLimit: 500,
  },
  pro_yearly: {
    planId: 'pro_yearly',
    billingCycle: 'yearly',
    priceInr: 999,
    itemLimit: 500,
  },
  business_monthly: {
    planId: 'business_monthly',
    billingCycle: 'monthly',
    priceInr: 799,
    itemLimit: 5000,
  },
  business_yearly: {
    planId: 'business_yearly',
    billingCycle: 'yearly',
    priceInr: 7999,
    itemLimit: 5000,
  },
  enterprise_monthly: {
    planId: 'enterprise_monthly',
    billingCycle: 'monthly',
    priceInr: 2499,
    itemLimit: 50000,
  },
};

async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing Authorization Bearer token' });
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Empty ID token' });
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}

function mapOffCategory(tags = []) {
  const joined = Array.isArray(tags) ? tags.join(' ').toLowerCase() : '';
  if (joined.includes('dairy') || joined.includes('milk') || joined.includes('cheese') || joined.includes('yogurt')) {
    return 'dairy';
  }
  if (joined.includes('beverage') || joined.includes('drink') || joined.includes('juice') || joined.includes('soda')) {
    return 'beverages';
  }
  if (joined.includes('cosmetic') || joined.includes('beauty') || joined.includes('skin')) {
    return 'cosmetics';
  }
  if (joined.includes('medicine') || joined.includes('supplement') || joined.includes('pharma')) {
    return 'medicine';
  }
  return 'groceries';
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'shelfguard',
    databaseId: firebaseConfig.firestoreDatabaseId,
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/barcode/:code', async (req, res) => {
  const rawCode = String(req.params.code || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
  if (!rawCode) {
    return res.status(400).json({ error: 'Barcode parameter is required' });
  }

  const preset = KNOWN_BARCODES[rawCode];
  if (preset) {
    return res.json({
      found: true,
      code: rawCode,
      ...preset,
      imageUrl: '',
      source: 'shelfguard_catalog',
    });
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(rawCode)}.json?fields=product_name,brands,categories_tags,image_front_small_url,quantity`,
      {
        signal: controller.signal,
        headers: {
          'User-Agent': 'ShelfGuard/1.0 (https://github.com/ATHARVP21/shelfguard)',
        },
      }
    );
    clearTimeout(timeout);

    if (response.ok) {
      const payload = await response.json();
      if (payload && payload.status === 1 && payload.product && payload.product.product_name) {
        const product = payload.product;
        return res.json({
          found: true,
          code: rawCode,
          name: String(product.product_name).slice(0, 120),
          brand: String(product.brands || '').split(',')[0].trim().slice(0, 80),
          category: mapOffCategory(product.categories_tags),
          defaultUnit: 'packs',
          defaultShelfLifeDays: 90,
          defaultPrice: 0,
          imageUrl: String(product.image_front_small_url || ''),
          source: 'open_food_facts',
        });
      }
    }
  } catch {
    clearTimeout(timeout);
  }

  return res.json({
    found: false,
    code: rawCode,
    name: '',
    brand: '',
    category: 'groceries',
    defaultUnit: 'pcs',
    defaultShelfLifeDays: 30,
    defaultPrice: 0,
    imageUrl: '',
    source: 'not_found',
  });
});

function escapeIcsText(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

app.post('/api/calendar-ics', (req, res) => {
  const items = Array.isArray(req.body?.items) ? req.body.items.slice(0, 200) : [];
  if (!items.length) {
    return res.status(400).json({ error: 'At least one item is required' });
  }

  const nowStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ShelfGuard//Expiry Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];

  items.forEach((item, index) => {
    const dateStr = String(item?.expiryDate || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
    const compactDate = dateStr.replace(/-/g, '');
    const name = escapeIcsText(String(item?.name || 'Item').slice(0, 120));
    const location = escapeIcsText(String(item?.location || 'Inventory').slice(0, 80));
    const qty = Number(item?.quantity || 1);
    const unit = escapeIcsText(String(item?.unit || 'pcs').slice(0, 24));
    const leadDays = Array.isArray(item?.reminderDays) && item.reminderDays.length
      ? item.reminderDays.filter((d) => Number.isFinite(Number(d)) && Number(d) >= 0 && Number(d) <= 90)
      : [7, 1, 0];

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:shelfguard-${compactDate}-${index}-${Date.now()}@shelfguard.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART;VALUE=DATE:${compactDate}`);
    lines.push(`SUMMARY:Expiry Alert: ${name}`);
    lines.push(`DESCRIPTION:ShelfGuard reminder for ${name} (${qty} ${unit}) in ${location}. Use or apply clearance markdown before ${dateStr}.`);
    lines.push(`LOCATION:${location}`);
    for (const d of leadDays.slice(0, 4)) {
      lines.push('BEGIN:VALARM');
      lines.push('ACTION:DISPLAY');
      lines.push(`DESCRIPTION:${name} expires in ${d} day(s)`);
      lines.push(Number(d) === 0 ? 'TRIGGER:PT9H' : `TRIGGER:-P${Math.round(Number(d))}D`);
      lines.push('END:VALARM');
    }
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="shelfguard-reminders.ics"');
  return res.send(lines.join('\r\n'));
});

app.get('/api/subscription/current', requireAuth, async (req, res) => {
  try {
    const ref = adminDb.collection('subscriptions').doc(req.user.uid);
    const snap = await ref.get();
    if (snap.exists) {
      return res.json(snap.data());
    }
    const starter = {
      ownerId: req.user.uid,
      ...PLAN_CATALOG.free,
      status: 'active',
      updatedAt: new Date().toISOString(),
    };
    await ref.set(starter);
    return res.json(starter);
  } catch (err) {
    console.error('Failed to read subscription:', err);
    return res.status(500).json({ error: 'Unable to load subscription state' });
  }
});

app.post('/api/subscription/select', requireAuth, async (req, res) => {
  const planId = String(req.body?.planId || '').trim();
  const plan = PLAN_CATALOG[planId];
  if (!plan) {
    return res.status(400).json({ error: 'Unsupported planId' });
  }
  try {
    const record = {
      ownerId: req.user.uid,
      planId: plan.planId,
      billingCycle: plan.billingCycle,
      priceInr: plan.priceInr,
      status: plan.planId === 'free' ? 'active' : 'trialing',
      itemLimit: plan.itemLimit,
      updatedAt: new Date().toISOString(),
    };
    await adminDb.collection('subscriptions').doc(req.user.uid).set(record);
    return res.json(record);
  } catch (err) {
    console.error('Failed to update subscription:', err);
    return res.status(500).json({ error: 'Unable to update subscription plan' });
  }
});

app.get('/api/audit-report', requireAuth, async (req, res) => {
  try {
    const snap = await adminDb
      .collection('expiryItems')
      .where('ownerId', '==', req.user.uid)
      .get();

    const today = new Date().toISOString().slice(0, 10);
    let totalItems = 0;
    let activeValue = 0;
    let atRiskValue = 0;
    let recoveredValue = 0;
    let expiredLoss = 0;
    const byCategory = {};

    snap.forEach((doc) => {
      const item = doc.data();
      totalItems += 1;
      const qty = Number(item.quantity || 0);
      const price = Number(item.unitPrice || 0);
      const gross = qty * price;
      const cat = String(item.category || 'other');
      byCategory[cat] = (byCategory[cat] || 0) + 1;

      if (item.status === 'consumed' || item.status === 'sold_clearance') {
        recoveredValue += Number(item.recoveredValue ?? gross);
      } else if (item.status === 'expired_discarded' || item.expiryDate < today) {
        expiredLoss += gross;
      } else {
        activeValue += gross;
        const diffDays = Math.ceil(
          (new Date(`${item.expiryDate}T00:00:00`).getTime() - new Date(`${today}T00:00:00`).getTime()) /
            86400000
        );
        if (diffDays <= 14) {
          atRiskValue += gross;
        }
      }
    });

    return res.json({
      generatedAt: new Date().toISOString(),
      ownerId: req.user.uid,
      totalItems,
      activeValue: Math.round(activeValue * 100) / 100,
      atRiskValue: Math.round(atRiskValue * 100) / 100,
      recoveredValue: Math.round(recoveredValue * 100) / 100,
      expiredLoss: Math.round(expiredLoss * 100) / 100,
      byCategory,
    });
  } catch (err) {
    console.error('Audit report error:', err);
    return res.status(500).json({ error: 'Unable to generate compliance audit report' });
  }
});

const distDir = path.join(__dirname, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir, { maxAge: '1h' }));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

const port = Number(process.env.PORT) || 8080;
const host = process.env.K_SERVICE ? '0.0.0.0' : '127.0.0.1';
app.listen(port, host, () => {
  console.log(`ShelfGuard server listening on http://localhost:${port}`);
});
