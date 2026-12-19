# Real-Time AI Intelligence Engine

An end-to-end AI intelligence platform that collects public news feeds, cleans and deduplicates articles in SQLite, detects real-world events, extracts explicitly mentioned vs. inferred entities, investigates downstream impacts, and generates structured, source-backed intelligence reports.

---

## Architecture Overview

```
Public RSS Sources & Custom Dispatches
  ↓
News Collector (rss-parser)
  ↓
ETL Cleaning & Deduplication (HTML stripping, ISO date normalization, SHA-256 hash)
  ↓
SQLite Database (data/intelligence.sqlite: articles, events, reports, alerts, rss_sources, pipeline_runs)
  ↓
AI Event Detection, Entity Extraction & Report Generation (Gemini via @google/genai)
  ↓
Optional Web Search Grounding (Google Search tool citations)
  ↓
Express REST API + React Interactive Dashboard
```

---

## Project Structure

- `server.ts` — Express server entry point (API routes + Vite dev middleware / production static serving)
- `server/db.ts` — SQLite schema (`node:sqlite`), ETL cleaning/deduplication helpers, seed dataset, and SQL queries
- `server/pipeline.ts` — RSS collector, Gemini structured JSON extraction (`ai.interactions.create`), search grounding, and evaluation benchmark
- `server/sqlite.d.ts` — TypeScript declaration for Node's built-in `node:sqlite`
- `src/App.tsx` — Main dashboard layout, navigation, and API orchestration
- `src/types.ts` — Shared TypeScript interfaces for articles, events, entities, reports, alerts, and metrics
- `src/components/` — Modular dashboard views:
  - `OverviewView.tsx` — System KPIs, pipeline flow breakdown, category distribution, recent events
  - `NewsExplorerView.tsx` — Searchable/filterable article explorer with single-click AI analysis
  - `EventExplorerView.tsx` — Structured events with severity evidence and explicit vs. inferred entities
  - `ReportsView.tsx` — 10-section intelligence briefings with web grounding enrichment
  - `AlertsView.tsx` — High-severity and new-event alerts
  - `PipelineEvaluationView.tsx` — RSS feed manager, SQLite run logs, project ZIP export, and evaluation benchmark
  - `SubmitArticleModal.tsx` — Custom article ingestion modal
- `index.html`, `package.json`, `tsconfig.json`, `vite.config.ts`, `metadata.json`, `.env.example` — App & build configuration

---

## Running Locally

### Prerequisites

- **Node.js v22+** (required for built-in `node:sqlite` and native TypeScript execution)
- A **Gemini API key** (`GEMINI_API_KEY`)

### Setup

1. Install dependencies:
   ```bash
   npm install
   ```

2. Create a `.env` file from `.env.example` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   Set `GEMINI_API_KEY="your_api_key_here"` in `.env`.

3. Start the development server (runs Express + Vite on port `3000`):
   ```bash
   npm run dev
   ```

4. Open `http://localhost:3000` in your browser.

### Production Build

```bash
npm run build
npm start
```

---

## Core API Endpoints

- `GET /api/overview` — Dashboard KPIs, recent events, active alerts
- `GET /api/articles` — List/filter collected articles
- `POST /api/articles/ingest` — Ingest a custom article with deduplication and optional immediate AI analysis
- `POST /api/articles/:id/analyze` — Run Gemini event detection, entity extraction, and report generation on one article
- `GET /api/events` — List/filter detected events
- `GET /api/reports` — List structured intelligence reports
- `POST /api/reports/:id/deepen` — Enrich a report using Gemini Google Search grounding
- `GET /api/alerts` — List alerts (`POST /api/alerts/:id/acknowledge` to acknowledge)
- `GET /api/sources` / `POST /api/sources` / `PATCH /api/sources/:id` — Manage RSS feed sources
- `POST /api/pipeline/collect` — Poll enabled RSS feeds and deduplicate into SQLite
- `POST /api/pipeline/analyze-pending` — Batch analyze pending articles
- `POST /api/evaluation/run` — Run the 4-case ground-truth evaluation benchmark
- `GET /api/export/project-zip` — Download the full project source archive as a `.zip` file
