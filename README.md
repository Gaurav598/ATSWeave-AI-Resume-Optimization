# ATSWeave

ATSWeave helps people build a resume, compare it with a job description, and export a text-based PDF. Tailoring a resume is useful only when it keeps the candidate's real experience intact, so the rewrite pipeline validates generated content against the source profile.

## Implemented features

- Auth.js Google OAuth, with an optional local demo-login setting.
- Architectural monochrome UI (`Inter` + `JetBrains Mono`, gallery alabaster light & obsidian dark modes, restrained emerald status accents, scroll-linked hero preview, spring navigation pills, and `prefers-reduced-motion` support).
- **Prisma 7.10.1** with `prisma.config.ts`, `prisma-client` generator (`src/generated/prisma`), and the PostgreSQL driver adapter (`@prisma/adapter-pg` + `pg`).
- Job-description analysis, keyword matching, AI-assisted rewriting, and a validation pass that blocks unsupported employers, schools, skills, and fabricated summary metrics.
- A local rules-based provider when no AI key is configured. Its output is **not** from Gemini or another live language model.
- A live **ATS Coach** tab right inside the resume editor (keywords, must-haves, sections, quantified bullets, action verbs, formatting health, and one-click missing keyword copy).
- **Before / After Tailoring Diff** showing original vs reworded bullets, updated summary, prioritized skills, and direct PDF / `.tex` downloads.
- Workspace dashboard with stats summary, search, mode filters, sorting, and quick PDF / `.tex` export; editor supports plain-text copy, JSON backup import/export, live LaTeX copy, and opt-in Tectonic LaTeX PDF compilation.
- A public PDF/text ATS checker with transparent heuristic scoring (**not** an official score from a commercial applicant tracking system).
- **Dedicated BullMQ worker + Redis pub/sub SSE**: when `REDIS_URL` is configured (default in Docker Compose), generation jobs execute in the standalone `worker` container (`scripts/worker.ts`) and stream live progress across containers via Redis pub/sub + replay lists. When `REDIS_URL` is empty, jobs fall back gracefully in-process.
- **Opt-in Tectonic LaTeX compile sidecar**: default PDFs render in-process via `@react-pdf/renderer`. Starting the optional `latex` profile (`docker compose --profile latex up -d latex`) and setting `LATEX_SERVICE_URL` enables `?engine=tectonic` and the editor's **Compile LaTeX PDF** action, with automatic fallback to React PDF if unavailable.
- SSRF-safe JD URL import, authenticated & abort-safe SSE job streaming, rate-limited AI endpoints, hardened security headers (`next.config.ts`), and hardened `latex-service/server.py` (optional bearer token, payload limits, concurrency cap, non-root user, dangerous TeX primitive blocker).

## Architecture and stack

```mermaid
flowchart LR
  Browser --> Next[Next.js 16.5 / React 19]
  Next --> Auth[Auth.js Google OAuth]
  Next --> DB[Prisma 7 / adapter-pg / PostgreSQL]
  Next --> Queue[BullMQ / Redis]
  Queue --> Worker[Standalone Worker container]
  Worker --> Pipeline[JD analysis → match → rewrite → validate]
  Worker --> PubSub[Redis Pub/Sub + Event Replay]
  PubSub --> Next
  Pipeline --> AI[Gemini, OpenAI, Grok, or rules fallback]
  Pipeline --> PDF[React PDF or opt-in Tectonic LaTeX]
  Pipeline --> Score[Custom ATS-style score]
```

TypeScript, Tailwind CSS 4, Prisma 7, Auth.js, BullMQ, Redis, Zod, and React PDF power the app.

## Local setup (Docker Compose)

Copy `.env.example` to `.env` (optional for quick local demo mode; `docker-compose.yml` treats it as `required: false`). Start the full stack — PostgreSQL 16, Redis 7, automatic idempotent schema push + template seeding (`db-init`), the standalone BullMQ `worker`, and the Next.js `app`:

```bash
docker compose up -d --build
```

The app runs at `http://localhost:3000`. Health check `/api/health` reports `database`, `redis`, `workerMode`, `worker`, `latex`, `pdfEngine`, `ai`, and `demoLogin`. Postgres binds to `127.0.0.1:55432` and Redis to `127.0.0.1:56379`.

> **Note on `db-init` showing stopped in Docker Desktop:** `db-init` is a one-shot initialization container (`restart: "no"`). It waits for Postgres to become healthy, runs `npx prisma db push && npx tsx prisma/seed.ts`, and exits cleanly with code `0` once all tables and 9 templates are synced. Only `postgres`, `redis`, `worker`, and `app` stay running.

### Opt-in Tectonic LaTeX compilation

By default, PDFs render in-process with `@react-pdf/renderer` (matching the live editor preview). To also enable true Tectonic LaTeX compilation:

```bash
docker compose --profile latex up -d latex
```

Then set `LATEX_SERVICE_URL="http://latex:8080"` (and optionally `LATEX_SERVICE_TOKEN` for bearer auth, or `LATEX_PDF_ENGINE="tectonic"` to make it the default) in `.env` and restart:

```bash
docker compose up -d app worker
```

When you update any `.env` value later (such as `GEMINI_API_KEY` or Google OAuth credentials), run `docker compose up -d app worker` — no rebuild needed.

## Local setup (Node.js)

Use Node.js 22+, npm, and PostgreSQL. Start the development database (and optional Redis) with `docker compose up -d postgres redis`, then copy `.env.example` to `.env`.

```bash
npm ci
npm run setup
npm run dev
# Optional separate terminal for BullMQ jobs (when REDIS_URL is set):
npm run worker
```

`npm run setup` generates the Prisma client (`src/generated/prisma`), pushes the schema, and idempotently upserts templates from `prisma/data/templates/*.json`.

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

`npm test` runs the automated unit tests (`scripts/run-tests.ts`) covering fabrication validation, AI coercion, ATS scoring, SSRF URL guarding, LaTeX escaping, unsafe TeX directive blocking, job event bus buffering/pub-sub, and mock provider behavior.

## Environment, security & Prisma 8 note

- Keep `.env` local (it is gitignored). In production, set `AUTH_DEMO_LOGIN="false"`, use a strong random `AUTH_SECRET`, configure Google OAuth redirect URLs, and set `LATEX_SERVICE_TOKEN` if running the Tectonic sidecar on a shared network.
- **Why Prisma 7.10.1 (not 8.0.1):** Prisma 8 is a pure-TS rewrite whose new Data Contract runtime is not yet compatible with `@auth/prisma-adapter@2.11.3`. Upgrading cleanly to Prisma 7.10.1 (`prisma.config.ts` + `@prisma/adapter-pg`) removes all Prisma 6 config deprecation warnings while keeping full Auth.js compatibility until an official Prisma 8 Auth.js adapter ships.
- Remaining optional product roadmap items: AI cover-letter generator and application tracker (Kanban).

## Attribution and licensing

Several bundled resume layouts derive from or reference external template projects. Their source URLs remain in the catalog and their license copies and credits are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Template cards render previews from the application using sample data; a neutral SVG is used for metadata.

Repository: [Gaurav598/ATSWeave-AI-Resume-Optimization](https://github.com/Gaurav598/ATSWeave-AI-Resume-Optimization)
