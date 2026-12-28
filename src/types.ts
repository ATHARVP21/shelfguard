export type WorkspaceMode = 'consumer' | 'business';
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';
export type CategoryId =
  | 'groceries'
  | 'dairy'
  | 'medicine'
  | 'cosmetics'
  | 'beverages'
  | 'documents'
  | 'subscriptions'
  | 'other';

export type EntryMethod = 'manual' | 'code' | 'barcode' | 'ocr';
export type ItemStatus =
  | 'active'
  | 'discounted'
  | 'consumed'
  | 'sold_clearance'
  | 'expired_discarded';

export type UrgencyBucket = 'expired' | 'critical' | 'warning' | 'safe' | 'archived';

export type PlanId =
  | 'free'
  | 'pro_monthly'
  | 'pro_yearly'
  | 'business_monthly'
  | 'business_yearly'
  | 'enterprise_monthly';

export interface WorkspaceProfile {
  id: string;
  ownerId: string;
  name: string;
  mode: WorkspaceMode;
  currency: CurrencyCode;
  defaultLeadDays: number[];
  notifyBrowser: boolean;
  notifyChannelLabel: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpiryItem {
  id: string;
  ownerId: string;
  workspaceMode: WorkspaceMode;
  name: string;
  brand: string;
  category: CategoryId;
  entryMethod: EntryMethod;
  barcode: string;
  rawCode: string;
  batchNumber: string;
  location: string;
  supplier: string;
  expiryDate: string;
  mfgDate: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  currency: CurrencyCode;
  reminderDays: number[];
  status: ItemStatus;
  discountPercent?: number;
  clearancePrice?: number;
  recoveredValue?: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SkuTemplate {
  id: string;
  ownerId: string;
  code: string;
  name: string;
  brand: string;
  category: CategoryId;
  defaultUnit: string;
  defaultPrice: number;
  defaultShelfLifeDays: number;
  defaultLocation: string;
  updatedAt: string;
}

export interface SubscriptionAccount {
  ownerId: string;
  planId: PlanId;
  billingCycle: 'free' | 'monthly' | 'yearly';
  priceInr: number;
  status: 'active' | 'trialing';
  itemLimit: number;
  updatedAt: string;
}

export interface ParsedCodeResult {
  matched: boolean;
  formatLabel: string;
  expiryDate?: string;
  mfgDate?: string;
  barcode?: string;
  batchNumber?: string;
  name?: string;
  brand?: string;
  category?: CategoryId;
  unit?: string;
  unitPrice?: number;
  location?: string;
  notes?: string;
}

export interface BarcodeLookupResult {
  found: boolean;
  code: string;
  name: string;
  brand: string;
  category: CategoryId;
  defaultUnit: string;
  defaultShelfLifeDays: number;
  defaultPrice: number;
  imageUrl: string;
  source: string;
}

export interface PlanDefinition {
  id: PlanId;
  tierKey: 'free' | 'pro' | 'business' | 'enterprise';
  title: string;
  audience: string;
  badge?: string;
  monthlyInr: number;
  yearlyInr: number;
  monthlyUsd: number;
  yearlyUsd: number;
  itemLimit: number;
  highlights: string[];
}
