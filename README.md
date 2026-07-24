# Invoice & PO Comparator

A real estate / property management dashboard for reconciling contractor invoices against
authorized Purchase Orders (POs). It uses the Gemini API to compare uploaded PO and invoice
documents line-by-line, flags discrepancies (quantity, price, vendor, PO ID mismatches), and
tracks cumulative billing against a PO's authorized budget across multiple invoices over time.

## Features

- Upload one Purchase Order and one or more Contractor Invoices (PDF, image, TXT, CSV)
- AI-driven line-item comparison with a deterministic regex-based fallback if the Gemini API
  is temporarily unavailable
- Detects invoices that reference the wrong PO and excludes them from cumulative totals
- Tracks cumulative billed amount vs. authorized PO budget across multiple invoices
- Per-PO invoice history stored server-side (in-memory) for the life of the server process

## Prerequisites

- Node.js 18+
- A Gemini API key — get one at https://aistudio.google.com/app/apikey

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and set your real Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and set `GEMINI_API_KEY` to your key. **Never commit `.env` to version control**
   (it's already excluded via `.gitignore`).
3. Run the app in development mode:
   ```bash
   npm run dev
   ```
   The app runs at http://localhost:3000

## Production build & deploy

```bash
npm run build
npm start
```

This builds the frontend with Vite and bundles the Express server with esbuild into
`dist/server.cjs`. Deploy the `dist/` folder plus `package.json` to any Node.js host
(Render, Railway, Fly.io, a VM, etc.), and set `GEMINI_API_KEY` as an environment
variable / secret on that platform — do not hardcode it in source.

## Notes for production use

- The current PO/invoice database is **in-memory only** — it resets whenever the server
  restarts. For real production use, replace `poDatabase` in `server.ts` with a persistent
  store (Postgres, MongoDB, etc.) before relying on this for actual audit records.
- File uploads are capped at ~20MB per request; adjust the `express.json({ limit })` /
  `express.urlencoded({ limit })` settings in `server.ts` if you need larger documents.
