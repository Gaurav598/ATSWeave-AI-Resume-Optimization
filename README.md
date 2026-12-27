# ATSWeave

ATSWeave helps people build a resume, compare it with a job description, and export a text-based PDF. Tailoring a resume is useful only when it keeps the candidate's real experience intact, so the rewrite pipeline validates generated content against the source profile.

## Implemented features

- Auth.js Google OAuth, with an optional local demo-login setting.
- Architectural monochrome UI (Inter + JetBrains Mono, gallery alabaster light & obsidian dark modes, restrained emerald status accents, scroll-linked hero preview, spring navigation pills, and `prefers-reduced-motion` support).
- Prisma-backed PostgreSQL profiles, resume templates, edits, saved versions, and generation jobs.
- Job-description analysis, keyword matching, AI-assisted rewriting, and a validation pass that blocks unsupported employers, schools, skills, and fabricated summary metrics.
- A local rules-based provider when no AI key is configured. Its output is **not** from Gemini or another live language model.
- A live **ATS Coach** tab right inside the resume editor (keywords, must-haves, sections, quantified bullets, action verbs, formatting health, and one-click missing keyword copy).
- **Before / After Tailoring Diff** showing original vs reworded bullets, updated summary, prioritized skills, and direct PDF / `.tex` downloads.
- Workspace dashboard with stats summary, search, mode filters, sorting, and quick PDF / `.tex` export; editor supports plain-text copy, JSON backup import/export, and live LaTeX copy.
- A public PDF/text ATS checker with transparent heuristic scoring (**not** an official score from a commercial applicant tracking system).
- SSRF-safe JD URL import, authenticated & abort-safe SSE job streaming, and rate-limited AI endpoints.
- In-process PDF rendering and export. Redis/BullMQ components exist, but the generation route currently starts work inside the web process; durable background worker execution is optional future hardening.

## Architecture and stack

```mermaid
flowchart LR
  Browser --> Next[Next.js 16 / React 19]
  Next --> Auth[Auth.js Google OAuth]
  Next --> DB[Prisma 6 / PostgreSQL]
  Next --> Pipeline[JD analysis → match → rewrite → validate]
  Pipeline --> AI[Gemini, OpenAI, Grok, or rules fallback]
  Pipeline --> PDF[PDF renderer]
  Pipeline --> Score[Custom ATS-style score]
```

TypeScript, Tailwind CSS 4, Prisma 6, Auth.js, Zod, and React PDF power the app. The connected pipeline is in `src/lib/ai/pipeline.ts`; AI provider selection is in `src/lib/ai/index.ts`.

## Local setup (Docker Compose)

Copy `.env.example` to `.env` (optional for quick local demo mode; `docker-compose.yml` treats it as `required: false`). Start the full stack — PostgreSQL 16, Redis 7, automatic idempotent schema push + template seeding (`db-init`), and the Next.js app:

```bash
docker compose up -d --build
```

The app runs at `http://localhost:3000` (health check at `/api/health`). Postgres binds to `127.0.0.1:55432` and Redis to `127.0.0.1:56379`. The optional Tectonic LaTeX service is under the `latex` profile (`docker compose --profile latex up`).

> **Note on `db-init` showing stopped in Docker Desktop:** `db-init` is a one-shot initialization container (`restart: "no"`). It waits for Postgres to become healthy, runs `npx prisma db push --skip-generate && npx tsx prisma/seed.ts`, and exits cleanly with code `0` once all tables and 9 templates are synced. Only `postgres`, `redis`, and `app` stay running.

When you update `.env` later (for example adding `GEMINI_API_KEY` or Google OAuth credentials), restart just the app container — no rebuild needed:

```bash
docker compose up -d app
```

## Local setup (Node.js)

Use Node.js 22+, npm, and PostgreSQL. Start the included development database with `docker compose up -d postgres`, then copy `.env.example` to `.env`. Set `AUTH_SECRET` to a fresh random value and configure Google OAuth (`AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`) for real sign-in. Its local callback is `http://localhost:3000/api/auth/callback/google`. `AUTH_DEMO_LOGIN=true` is for local demonstrations only. Set `AI_PROVIDER=gemini` and `GEMINI_API_KEY` for Gemini; an empty key selects the rules-based fallback.

```bash
npm ci
npm run setup
npm run dev
```

`npm run setup` creates/updates the schema and idempotently upserts templates from `prisma/data/templates/*.json`.

## Validation

```bash
npx prisma validate
npm run db:generate
npx next typegen
npx tsc --noEmit
npm run lint
npm run verify
npm test
npm run build
```

`npm test` runs the automated unit tests (`scripts/run-tests.ts`) covering fabrication validation, AI coercion, ATS scoring, SSRF URL guarding, LaTeX injection, and mock provider behavior.

## Environment & security notes

- Keep `.env` local (it is gitignored). In production, set `AUTH_DEMO_LOGIN="false"`, use a strong random `AUTH_SECRET`, and configure Google OAuth redirect URLs.
- AI endpoints are rate-limited against PostgreSQL, `/api/jd/import` blocks internal/private IPs and unsafe redirects (SSRF protection), and `/api/generate/stream` enforces auth + job ownership.
- **Known optional future upgrades:** migrating `prisma` 6.19 → 8 (`prisma.config.ts`), wiring `latex-service/` (Tectonic) as an opt-in true-LaTeX compile mode, running BullMQ/Redis jobs in a separate worker container, and adding cover-letter generation / application tracking.

## Attribution and licensing

Several bundled resume layouts derive from or reference external template projects. Their source URLs remain in the catalog and their license copies and credits are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Template cards render previews from the application using sample data; a neutral SVG is used for metadata.

Repository: [Gaurav598/ATSWeave-AI-Resume-Optimization](https://github.com/Gaurav598/ATSWeave-AI-Resume-Optimization)
