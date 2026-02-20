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
- PostgreSQL + Prisma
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

Wordbook source files are loaded from:

- `data/wordbooks/manifest.json`
- `data/wordbooks/*.txt`

Text file format is line-based:

```text
word
word|lemma|level|pos|definitionZh|definitionEn
```

Only `word` is required. You can replace the bundled files with official lists and rerun seed.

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

1. Replace files under `data/wordbooks/*.txt`
2. Optionally update `data/wordbooks/manifest.json`
3. Run `pnpm prisma:seed` again

4. Start app:

```bash
pnpm dev
```

## Testing

```bash
pnpm test
```

Current tests cover picker, quality gate, SRS update, and prompt generation.

## Notes

- Authentication is invite-only; unauthenticated emails become pending access requests.
- Magic links are currently printed to server logs (no SMTP integration in this phase).
- Offline dictionary data defaults to built-in fallback and supports external pack via `OFFLINE_DICTIONARY_PACK_URL`.
- Dictionary phonetic/audio fallback uses `dictionaryapi.dev`.
- Daily dictionary sync can be triggered by GitHub Actions calling `/api/internal/dictionary/sync`.
- Feedback trace is queryable by story id via `/api/story/:id/feedback-trace`.
- Zhipu is supported via `LLM_PROVIDER=zhipu`, `LLM_MODEL=glm-4-flash` (or another GLM model), and `ZHIPU_API_KEY`.
