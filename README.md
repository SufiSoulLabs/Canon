# Canon

An intuition-first mastery roadmap generator and competence handbook for any profession. Enter a target role to generate a prerequisite-ordered syllabus with compounding solo-local projects, live-verified primary resources, capability gates, realistic pace projections, and PDF export.

## Architecture

Canon runs a full-stack React + Vite + Express server (`server.ts`) backed by a 3-stage curriculum pipeline:

1. **Stage 1 — Live-Grounded Curriculum Architecture**: Runs a domain-agnostic current-year search pre-pass to anchor active open standards and core pillars, then generates prerequisite-ordered phases, a locked compounding `projectSpine`, and a `jobReadyAfterPhase` milestone (~60–70% core vs. senior mastery).
2. **Stage 2 — Parallel Phase Expansion**: Expands phases in parallel batches with full-roadmap context—producing intuition-first topics, module `misconceptionTrap` checks, canonical resources (default 2/module, `<=100p` book slices, honest scope-based active hours), solo-local projects, and falsifiable readiness criteria.
3. **Stage 3 — Verification, Balancing & Semantic Audit**:
   - **SSRF-safe 4-pass live link verification**: HTTP reachability check, bare-root homepage title guard, deterministic recovery (parent-path walk, MIT OCW, Crossref, Open Library, arXiv), and live-verified Google Search repair.
   - **Post-repair URL & fuzzy title deduplication** (allowing non-overlapping book slices).
   - **Deterministic free-resource & backup backfill**: guarantees `>=1` verified free primary resource per module.
   - **Upward phase hour balancing** (`~45–55%` study / `~45–55%` hands-on build) and realistic `1.0x–1.35x` calendar projections (`<=6 days/week`).
   - **Semantic coherence audit**: checks for untaught project prerequisites, omitted planned core mechanisms, or inaccessible hardware/cloud setups, surgically repairing only failing phases.

## Quick Start

### Prerequisites
- Node.js 22+
- A Gemini API key

### Local Development

```bash
npm install
cp .env.example .env
# Add your GEMINI_API_KEY to .env
npm run dev
```

The app runs on `http://localhost:3000`.

### Production Build

```bash
npm run build
NODE_ENV=production npm start
```

## Scripts

- `npm run dev` — Start Express + Vite middleware in development (`tsx server.ts`)
- `npm run build` — Build the production frontend bundle (`vite build`)
- `npm start` — Run the production server (`node server.ts`)
- `npm run lint` — TypeScript type-check (`tsc --noEmit`)
- `npm run clean` — Remove `dist/`

## Environment Variables

See `.env.example`:

- `GEMINI_API_KEY` (required) — Server-side API key; never exposed to the browser.
- `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL` (optional) — Override the default Gemini model IDs if your external API key uses different model aliases (e.g., `gemini-2.5-pro` and `gemini-2.5-flash`).
- `PORT` (optional) — HTTP port, defaults to `3000`.

## Swapping LLM Providers (Claude / OpenAI)

All LLM API calls are isolated in `server.ts` behind two patterns so another developer or AI coding agent can switch providers without touching prompts, schemas, or the Stage 3 HTTP verifier:

1. **Structured JSON calls (1 function):** Replace `generateContentWithFallback` in `server.ts` (used by Stage 1 outline, Stage 2 phase expansion, Stage 3.6 semantic audit, `/api/roadmap/refine-phase`, and `/api/gate/*`) with your provider's structured JSON / tool-schema call.
2. **Web-search-grounded text calls (3 functions):** Replace the `tools: [{ googleSearch: {} }]` calls inside `fetchFieldLandscapeBrief`, `repairUrlsWithGroundedSearch`, and `backfillUnderfilledModuleResources` with your provider's web search tool (e.g., Anthropic's `web_search` tool or Tavily/Brave/Exa). Stage 3's deterministic HTTP, parent-path, MIT OCW, Crossref, Open Library, and arXiv checks require no LLM key and work unchanged.

## Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide icons, jsPDF
- **Backend**: Express, TypeScript (`tsx` / Node 22 native TS), `@google/genai`
