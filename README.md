# StoryLex

StoryLex is a contextual vocabulary learning app with a closed loop:

1. pick words from wordbook
2. generate EN+ZH story
3. run quality gates and retries
4. submit learning scores
5. update SRS and review list
6. collect system/user feedback trace

## Stack

- Next.js App Router (TypeScript)
- Cloudflare Workers (OpenNext) + Cloudflare Pages (optional static sites)
- Neon PostgreSQL + Prisma (Neon adapter)
- Cloudflare R2 (dictionary pack object storage)
- Pluggable LLM provider (`mock` / `zhipu` / `openai`)
- Invite-only auth with magic link sessions
- Offline-first dictionary with online phonetic/audio fallback

## Built-in Wordbooks

Current system ships with 7 built-in wordbooks:

- `wb_oxford_3000` (Oxford 3000)
- `wb_toefl_core` (TOEFL)
- `wb_ielts_core` (IELTS)
- `wb_cet4_core` (CET-4)
- `wb_cet6_core` (CET-6)
- `wb_kaoyan_core` (Kaoyan)
- `wb_gaokao_core` (Gaokao)

Wordbook files are generated from external source snapshots and loaded from:

- `data/wordbooks/manifest.json`
- `data/wordbooks/*.txt`
- `data/sources/vendor/manifest.json`
- `data/sources/normalized/merged_lexicon.json` (build output)

Text file format is line-based:

```text
word
word|lemma|level|pos|definitionZh|definitionEn
```

Only `word` is required for manual files, but the recommended flow is vendor snapshot -> scripts -> generated txt files.

## External Source Pipeline

This phase uses two local snapshots:

- `remix-words-funny` webp images for OCR word extraction
- `Aictionary` JSON entries for dictionary senses/definitions

Place snapshots in:

- `data/sources/vendor/remix-words-funny/webp/`
- `data/sources/vendor/aictionary/dictionary/`

Then run:

```bash
pnpm words:all
pnpm prisma:seed
```

Script output:

- `data/sources/normalized/remix_ocr_words.json`
- `data/sources/normalized/merged_lexicon.json`
- regenerated `data/wordbooks/*.txt`

Notes:

- OCR relies on local `tesseract` (`OCR_TESSERACT_BIN`) and optional `sips` preprocess on macOS.
- If `tesseract` is unavailable, extractor falls back to filename-based token extraction with warning.

## API Endpoints

### Learning
- `POST /api/story/generate`
- `POST /api/learn/submit`
- `GET /api/review/today?wordbookId=wb_oxford_3000`
- `GET /api/wordbooks`
- `POST /api/story/feedback`
- `GET /api/story/:id/feedback-trace`

### Auth
- `POST /api/auth/request-link`
- `GET /api/auth/verify?token=...&locale=...`
- `POST /api/auth/logout`
- `GET /api/auth/session`

### Dictionary
- `GET /api/dictionary/search?q=word&limit=20`
- `GET /api/dictionary/entry?word=adapt`
- `POST /api/internal/dictionary/sync` (`x-sync-secret` required)

### Admin
- `GET/POST /api/admin/invitations`
- `POST /api/admin/invitations/:id/revoke`
- `GET /api/admin/access-requests`
- `POST /api/admin/access-requests/:id/approve`
- `POST /api/admin/access-requests/:id/reject`

## Pages

- `/zh` and `/en` localized dashboard
- `/zh/generate`, `/en/generate`
- `/zh/story/:id`, `/en/story/:id`
- `/zh/review`, `/en/review`
- `/zh/progress`, `/en/progress`
- `/zh/dictionary`, `/en/dictionary`
- `/zh/login`, `/en/login`
- `/zh/admin/invites`, `/en/admin/invites` (admin only)

## Quick Start

1. Configure environment:

```bash
cp .env.example .env
```

Set your `ZHIPU_API_KEY` in `.env` before generating stories with real model calls.
For invite/admin login, set `ADMIN_EMAILS` to a comma-separated email list.

2. Install dependencies:

```bash
pnpm install
```

3. Run Prisma migration and seed:

```bash
pnpm prisma:migrate
pnpm prisma:generate
pnpm prisma:seed
```

To use your official wordbook files:

1. Place vendor snapshots under `data/sources/vendor/*`
2. Run `pnpm words:all`
3. Run `pnpm prisma:seed` again

4. Start app:

```bash
pnpm dev
```

## Cloudflare Deploy

### Worker app (main app)

- Build preview locally:

```bash
pnpm preview
```

- Deploy to Cloudflare Worker:

```bash
pnpm deploy
```

Required deployment variables:

- `DATABASE_URL` (Neon Postgres URL)
- `PRISMA_USE_NEON=true`
- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`
- `R2_DICTIONARY_PACK_KEY` (default: `dictionary/latest.json`)

Cloudflare runtime config lives in `wrangler.jsonc`.

### GitHub Secrets vs Cloudflare Runtime

Use both scopes together:

1. GitHub repository secrets are consumed by workflows.
2. Cloudflare runtime vars/secrets are consumed by the deployed worker process.

GitHub repository secrets (required for workflows):

- `DATABASE_URL`
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `APP_BASE_URL`
- `SYNC_JOB_SECRET`
- `LLM_PROVIDER` (fixed: `zhipu`)
- `LLM_MODEL` (example: `glm-4-flash-250414`)
- `CLOUDFLARE_PAGES_PROJECT_NAME` (only when using Pages workflow)

Cloudflare Worker runtime (Dashboard -> Worker -> Variables and Secrets):

- Secret: `DATABASE_URL`
- Secret: `ZHIPU_API_KEY`
- Secret: `AUTH_COOKIE_SECRET`
- Secret: `SYNC_JOB_SECRET`
- Var: `LLM_PROVIDER=zhipu`
- Var: `LLM_MODEL=glm-4-flash-250414`
- Var: `APP_BASE_URL=https://<your-domain>`
- Var: `PRISMA_USE_NEON=true` (already set in `wrangler.jsonc`)
- Var: `R2_DICTIONARY_PACK_KEY=dictionary/latest.json` (already set in `wrangler.jsonc`)
- Optional var: `ADMIN_EMAILS`

Consistency rules:

- GitHub `SYNC_JOB_SECRET` must exactly match Cloudflare runtime `SYNC_JOB_SECRET`.
- GitHub `APP_BASE_URL` must match Cloudflare runtime `APP_BASE_URL`.
- GitHub `LLM_PROVIDER/LLM_MODEL` should match Cloudflare runtime values.

### Pages (optional static site)

Main StoryLex app is deployed to Workers. Pages is optional for static sites (for example `docs-site/` or `marketing/`).

## Testing

```bash
pnpm test
```

Current tests cover picker, quality gate, SRS update, and prompt generation.

## CI/CD

- CI: `.github/workflows/ci.yml`
  - Typecheck, tests, Next build, OpenNext worker build smoke.
- Worker deploy: `.github/workflows/deploy-worker.yml`
  - `prisma migrate deploy` + Worker deployment + endpoint health checks.
- Pages deploy (optional): `.github/workflows/deploy-pages.yml`
  - Deploys static directory (`docs-site/` or `marketing/`) to Cloudflare Pages.
- Dictionary sync schedule remains in `.github/workflows/dictionary-sync.yml`.

## Notes

- Authentication is invite-only; unauthenticated emails become pending access requests.
- Magic links are currently printed to server logs (no SMTP integration in this phase).
- Offline dictionary pack load order is: R2 (`DICTIONARY_PACK_BUCKET` + `R2_DICTIONARY_PACK_KEY`) then `OFFLINE_DICTIONARY_PACK_URL` HTTP fallback.
- Dictionary phonetic/audio fallback uses `dictionaryapi.dev`.
- Daily dictionary sync can be triggered by GitHub Actions calling `/api/internal/dictionary/sync`.
- Feedback trace is queryable by story id via `/api/story/:id/feedback-trace`.
- Zhipu is supported via `LLM_PROVIDER=zhipu`, `LLM_MODEL=glm-4-flash` (or another GLM model), and `ZHIPU_API_KEY`.
