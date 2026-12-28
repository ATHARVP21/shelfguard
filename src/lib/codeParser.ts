import type { CategoryId, ParsedCodeResult } from '../types';
import { addDaysIso, addMonthsIso } from './dateUtils';

const MONTHS_MAP: Record<string, number> = {
  JAN: 1,
  JANUARY: 1,
  FEB: 2,
  FEBRUARY: 2,
  MAR: 3,
  MARCH: 3,
  APR: 4,
  APRIL: 4,
  MAY: 5,
  JUN: 6,
  JUNE: 6,
  JUL: 7,
  JULY: 7,
  AUG: 8,
  AUGUST: 8,
  SEP: 9,
  SEPT: 9,
  SEPTEMBER: 9,
  OCT: 10,
  OCTOBER: 10,
  NOV: 11,
  NOVEMBER: 11,
  DEC: 12,
  DECEMBER: 12,
};

interface QuickSkuPreset {
  name: string;
  brand: string;
  category: CategoryId;
  unit: string;
  unitPrice: number;
  shelfLifeDays: number;
  location: string;
}

export const QUICK_SKU_PRESETS: Record<string, QuickSkuPreset> = {
  'MILK-1L': {
    name: 'Fresh Full Cream Milk 1L',
    brand: 'Amul',
    category: 'dairy',
    unit: 'packs',
    unitPrice: 68,
    shelfLifeDays: 4,
    location: 'Fridge Door',
  },
  'DOLO-650': {
    name: 'Dolo-650 Paracetamol (15 Tabs)',
    brand: 'Micro Labs',
    category: 'medicine',
    unit: 'strips',
    unitPrice: 34,
    shelfLifeDays: 540,
    location: 'Medicine Cabinet',
  },
  'BREAD-WW': {
    name: 'Whole Wheat Sandwich Bread',
    brand: 'Harvest Gold',
    category: 'dairy',
    unit: 'loaves',
    unitPrice: 55,
    shelfLifeDays: 5,
    location: 'Counter Basket',
  },
  'PANEER-200': {
    name: 'Fresh Malai Paneer 200g',
    brand: 'Mother Dairy',
    category: 'dairy',
    unit: 'packs',
    unitPrice: 95,
    shelfLifeDays: 10,
    location: 'Chiller Shelf',
  },
  'SUN-SPF50': {
    name: 'Matte Sunscreen SPF 50 50ml',
    brand: 'Minimalist',
    category: 'cosmetics',
    unit: 'tubes',
    unitPrice: 399,
    shelfLifeDays: 365,
    location: 'Bath Shelf',
  },
  'PASSPORT-DOC': {
    name: 'Passport / ID Renewal Reminder',
    brand: 'Govt Document',
    category: 'documents',
    unit: 'docs',
    unitPrice: 1500,
    shelfLifeDays: 365,
    location: 'Document Vault',
  },
};

function lastDayOfMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function toIsoDate(year: number, month: number, day: number): string | undefined {
  if (year < 2000 || year > 2099 || month < 1 || month > 12) return undefined;
  const maxDay = lastDayOfMonth(year, month);
  const resolvedDay = day === 0 ? maxDay : day;
  if (resolvedDay < 1 || resolvedDay > maxDay) return undefined;
  return `${year}-${String(month).padStart(2, '0')}-${String(resolvedDay).padStart(2, '0')}`;
}

function gs1YYMMDDToIso(yymmdd: string): string | undefined {
  if (!/^\d{6}$/.test(yymmdd)) return undefined;
  const yy = Number(yymmdd.slice(0, 2));
  const mm = Number(yymmdd.slice(2, 4));
  const dd = Number(yymmdd.slice(4, 6));
  const fullYear = 2000 + yy;
  return toIsoDate(fullYear, mm, dd);
}

function normalizeYear(rawYear: number): number {
  return rawYear < 100 ? 2000 + rawYear : rawYear;
}

export function parseDateToken(token: string): string | undefined {
  const clean = token.trim().toUpperCase();

  const isoMatch = clean.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (isoMatch) {
    return toIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  const dmyMatch = clean.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/);
  if (dmyMatch) {
    const first = Number(dmyMatch[1]);
    const second = Number(dmyMatch[2]);
    const yr = normalizeYear(Number(dmyMatch[3]));
    if (second <= 12) {
      return toIsoDate(yr, second, first);
    }
    if (first <= 12) {
      return toIsoDate(yr, first, second);
    }
  }

  const myMatch = clean.match(/^(\d{1,2})[-/.](\d{2,4})$/);
  if (myMatch) {
    const month = Number(myMatch[1]);
    const yr = normalizeYear(Number(myMatch[2]));
    return toIsoDate(yr, month, 0);
  }

  const dMonthY = clean.match(/^(\d{1,2})?\s*([A-Z]{3,9})\s*[-/,']?\s*(\d{2,4})$/);
  if (dMonthY) {
    const month = MONTHS_MAP[dMonthY[2]];
    if (month) {
      const yr = normalizeYear(Number(dMonthY[3]));
      const day = dMonthY[1] ? Number(dMonthY[1]) : 0;
      return toIsoDate(yr, month, day);
    }
  }

  return undefined;
}

function parseGs1String(raw: string): ParsedCodeResult | null {
  const cleaned = raw.trim().replace(/^\]C1|^\]d2|^\]Q3/i, '');

  const bracketed = /\((01|17|11|10|21)\)/.test(cleaned);
  if (bracketed) {
    const gtin = cleaned.match(/\(01\)(\d{14})/)?.[1];
    const exp = cleaned.match(/\(17\)(\d{6})/)?.[1];
    const mfg = cleaned.match(/\(11\)(\d{6})/)?.[1];
    const lot = cleaned.match(/\(10\)([^\(]{1,20})/)?.[1];
    const expiryDate = exp ? gs1YYMMDDToIso(exp) : undefined;
    const mfgDate = mfg ? gs1YYMMDDToIso(mfg) : undefined;
    if (gtin || expiryDate || lot) {
      return {
        matched: true,
        formatLabel: 'GS1-128 / DataMatrix (AI Bracketed)',
        barcode: gtin ? gtin.replace(/^0/, '') : undefined,
        expiryDate,
        mfgDate,
        batchNumber: lot?.trim(),
        notes: 'Parsed via GS1 Application Identifiers',
      };
    }
  }

  // Unbracketed GS1 starting with 01 + 14-digit GTIN + 17 + YYMMDD (+ optional 10 batch)
  const unbracketed = cleaned.match(/^01(\d{14})(?:11(\d{6}))?17(\d{6})(?:10([A-Za-z0-9_-]{1,20}))?/);
  if (unbracketed) {
    const gtin = unbracketed[1];
    const mfgDate = unbracketed[2] ? gs1YYMMDDToIso(unbracketed[2]) : undefined;
    const expiryDate = gs1YYMMDDToIso(unbracketed[3]);
    const lot = unbracketed[4];
    if (expiryDate) {
      return {
        matched: true,
        formatLabel: 'GS1-128 Compact Retail/Pharma',
        barcode: gtin.replace(/^0/, ''),
        expiryDate,
        mfgDate,
        batchNumber: lot,
        notes: 'Parsed compact GS1 GTIN + (17) Expiry + (10) Batch',
      };
    }
  }

  return null;
}

export function parseSmartCode(input: string): ParsedCodeResult {
  const raw = input.trim();
  if (!raw) {
    return { matched: false, formatLabel: 'Waiting for code input' };
  }

  // 1. JSON QR payload
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const expRaw = String(obj.exp || obj.expiry || obj.expiryDate || '');
      const expiryDate = parseDateToken(expRaw);
      if (expiryDate || obj.name || obj.n) {
        return {
          matched: true,
          formatLabel: 'QR JSON Smart Tag',
          name: String(obj.name || obj.n || ''),
          brand: String(obj.brand || obj.b || ''),
          expiryDate,
          batchNumber: String(obj.lot || obj.batch || ''),
          barcode: String(obj.barcode || obj.gtin || ''),
          unitPrice: obj.price ? Number(obj.price) : undefined,
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Pipe-delimited ShelfGuard QR code: SG|Name|YYYY-MM-DD|Batch|Price
  if (raw.toUpperCase().startsWith('SG|')) {
    const [, name, exp, lot, price] = raw.split('|');
    const expiryDate = exp ? parseDateToken(exp) : undefined;
    return {
      matched: true,
      formatLabel: 'ShelfGuard Quick Share Code',
      name: name?.trim(),
      expiryDate,
      batchNumber: lot?.trim(),
      unitPrice: price ? Number(price) : undefined,
    };
  }

  // 3. GS1-128 / GS1 DataMatrix
  const gs1 = parseGs1String(raw);
  if (gs1) return gs1;

  // 4. Quick Store SKU preset (e.g., MILK-1L, DOLO-650)
  const upper = raw.toUpperCase();
  if (QUICK_SKU_PRESETS[upper]) {
    const p = QUICK_SKU_PRESETS[upper];
    return {
      matched: true,
      formatLabel: `Quick SKU Code (${upper})`,
      name: p.name,
      brand: p.brand,
      category: p.category,
      unit: p.unit,
      unitPrice: p.unitPrice,
      location: p.location,
      expiryDate: addDaysIso(p.shelfLifeDays),
      notes: `Auto-calculated +${p.shelfLifeDays} days from Quick SKU`,
    };
  }

  // 5. Mfg + Shelf life expression: MFG:2026-06-01+12M or MFG 01/2026 +180D
  const mfgPlus = upper.match(
    /(?:MFG|MFD|PKD|PROD)?[:\s]*([0-9A-Z/.-]{5,14})\s*\+\s*(\d{1,3})\s*(D|DAY|DAYS|M|MO|MON|MONTH|MONTHS|Y|YR|YRS|YEAR|YEARS)/
  );
  if (mfgPlus) {
    const mfgIso = parseDateToken(mfgPlus[1]);
    const amount = Number(mfgPlus[2]);
    const unitChar = mfgPlus[3][0];
    if (mfgIso && Number.isFinite(amount) && amount > 0) {
      let expiryDate = mfgIso;
      if (unitChar === 'D') expiryDate = addDaysIso(amount, mfgIso);
      if (unitChar === 'M') expiryDate = addMonthsIso(amount, mfgIso);
      if (unitChar === 'Y') expiryDate = addMonthsIso(amount * 12, mfgIso);
      return {
        matched: true,
        formatLabel: 'Manufacture Date + Shelf Life',
        mfgDate: mfgIso,
        expiryDate,
        notes: `Computed ${mfgIso} + ${amount}${unitChar}`,
      };
    }
  }

  // 6. Cosmetic PAO code (6M, 12M, 24M, PAO 12M)
  const paoMatch = upper.match(/^(?:PAO[:\s]*)?(\d{1,2})\s*M$/);
  if (paoMatch) {
    const months = Number(paoMatch[1]);
    if (months >= 1 && months <= 60) {
      return {
        matched: true,
        formatLabel: `Cosmetic PAO (${months} Months After Opening)`,
        category: 'cosmetics',
        expiryDate: addMonthsIso(months),
        notes: `Opened today + ${months} months PAO`,
      };
    }
  }

  // 7. Julian 5-digit date code (YYDDD or JYYDDD, e.g., 27045 -> 2027 day 45)
  const julianMatch = upper.match(/^J?(\d{2})(\d{3})$/);
  if (julianMatch) {
    const yr = 2000 + Number(julianMatch[1]);
    const doy = Number(julianMatch[2]);
    if (doy >= 1 && doy <= 366) {
      const start = `${yr}-01-01`;
      return {
        matched: true,
        formatLabel: 'Julian Batch Date Code (YYDDD)',
        expiryDate: addDaysIso(doy - 1, start),
        batchNumber: upper,
        notes: `Day ${doy} of ${yr}`,
      };
    }
  }

  // 8. Prefixed text EXP / BB / USE BY + Optional LOT/BATCH
  const expPrefixed = upper.match(
    /(?:EXP(?:IRY)?|BB|BEST\s*BEFORE|USE\s*BY)[:\s-]+([0-9A-Z/.,\s-]{4,20})/
  );
  if (expPrefixed) {
    const parsed = parseDateToken(expPrefixed[1]);
    const batch = upper.match(/(?:LOT|BATCH|B\.?NO)[:\s-]+([A-Z0-9_-]{2,24})/)?.[1];
    if (parsed) {
      return {
        matched: true,
        formatLabel: 'Label Expiry String',
        expiryDate: parsed,
        batchNumber: batch,
      };
    }
  }

  // 9. Plain numeric barcode (8-14 digits)
  if (/^\d{8,14}$/.test(raw)) {
    return {
      matched: true,
      formatLabel: 'Retail Barcode Number (EAN/UPC)',
      barcode: raw,
      notes: 'Ready for product lookup',
    };
  }

  // 10. Direct date string
  const directDate = parseDateToken(raw);
  if (directDate) {
    return {
      matched: true,
      formatLabel: 'Direct Date Code',
      expiryDate: directDate,
    };
  }

  return { matched: false, formatLabel: 'Unrecognized code format' };
}

export function extractExpiryFromOcrText(rawText: string): {
  expiryDate?: string;
  mfgDate?: string;
  batchNumber?: string;
  matchedSnippet?: string;
} {
  const normalized = rawText
    .replace(/\r/g, '\n')
    .replace(/[|]/g, '1')
    .toUpperCase();

  const lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  let expiryDate: string | undefined;
  let mfgDate: string | undefined;
  let matchedSnippet: string | undefined;

  const batchMatch = normalized.match(
    /(?:LOT(?:\s*NO\.?)?|BATCH(?:\s*NO\.?)?|B\.?\s*NO\.?)[:\s-]*([A-Z0-9-]{2,20})/
  );
  const batchNumber = batchMatch?.[1];

  for (const line of lines) {
    const parsed = parseSmartCode(line);
    if (parsed.matched && parsed.expiryDate && !expiryDate) {
      expiryDate = parsed.expiryDate;
      mfgDate = parsed.mfgDate;
      matchedSnippet = line;
      break;
    }

    const expMatch = line.match(
      /(?:EXP|EXPIRY|USE\s*BY|BEST\s*BEFORE|BB)[^0-9A-Z]*(\d{1,2}[-/.\s][A-Z0-9]{2,9}[-/.\s]\d{2,4}|\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2})/
    );
    if (expMatch && !expiryDate) {
      const dt = parseDateToken(expMatch[1]);
      if (dt) {
        expiryDate = dt;
        matchedSnippet = line;
        break;
      }
    }
  }

  if (!expiryDate) {
    const fallbackDates =
      normalized.match(
        /\b(\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|SEPT|OCT|NOV|DEC)[A-Z]*\s+\d{2,4}|\d{1,2}[-/.]\d{4})\b/g
      ) || [];
    const parsedDates = fallbackDates
      .map((d) => ({ raw: d, iso: parseDateToken(d) }))
      .filter((x): x is { raw: string; iso: string } => Boolean(x.iso))
      .sort((a, b) => a.iso.localeCompare(b.iso));

    if (parsedDates.length > 0) {
      const latest = parsedDates[parsedDates.length - 1];
      expiryDate = latest.iso;
      matchedSnippet = latest.raw;
      if (parsedDates.length > 1) {
        mfgDate = parsedDates[0].iso;
      }
    }
  }

  return { expiryDate, mfgDate, batchNumber, matchedSnippet };
}
