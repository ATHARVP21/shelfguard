# ShelfGuard — Smart Expiry Date Reminder App & Store Loss-Recovery Platform

ShelfGuard is a full-stack Progressive Web App (PWA) and commercial website designed for both **households (B2C)** and **pharmacies, grocery/kirana stores, bakeries, and cafes (B2B)** to prevent expiry waste and recover near-expiry inventory revenue.

## Key Capabilities

- **4 Ways to Add Expiry Dates:**
  - **Manual Entry** with smart shelf-life presets (`+3d`, `+7d`, `+15d`, `+1m`, `+3m`, `+6m`, `+1y`), category defaults, and customizable reminder lead days (`30d / 14d / 7d / 3d / 1d / Today`).
  - **Smart Code Parser** supporting **GS1-128 / DataMatrix** Application Identifiers (`(01)` GTIN, `(17)` Expiry, `(11)` Mfg, `(10)` Batch/Lot), **Mfg + Shelf Life** (`MFG:2026-06-15+12M`), **Julian Batch Codes** (`27095`), **Cosmetic PAO** (`PAO 6M`), **Quick Store SKUs** (`MILK-1L`, `DOLO-650`), and **ShelfGuard QR Payloads**.
  - **Live Camera & Photo Barcode/QR Scanner** (`@zxing/browser`) with instant lookup via your saved SKU Catalog, built-in retail presets, and **Open Food Facts** (`/api/barcode/:code`).
  - **Printed Label Photo OCR** (`tesseract.js`) to extract `EXP`, `BEST BEFORE`, `USE BY`, and `BATCH NO` straight from package photos.
- **Reminder & Alert Automation:**
  - FEFO (First-Expired, First-Out) urgency dashboard (`Expired`, `Critical <=3d`, `Soon <=14d`, `Safe`).
  - Browser Push notifications, downloadable **Google / Apple Calendar (`.ics`)** alarms (`/api/calendar-ics`), and 1-click **WhatsApp Daily Digest** copy.
- **B2C & B2B Monetization & Cash Recovery:**
  - **1-Click Clearance Markdown Tool**: apply discount percentages, print shelf price tags, broadcast clearance deals via WhatsApp, and log exact revenue recovered.
  - **Interactive ROI Savings Calculator** & **B2C / B2B Subscription Plans** (`Starter Vault`, `Home Pro`, `Store & Pharmacy Pro`, `Multi-Store Chain`).
  - **Compliance & Audits**: CSV inventory export and server-verified valuation audit report (`/api/audit-report`).

## Running Locally

```bash
bun install
bun run build
bun run start
```

Open `http://localhost:8080`.
