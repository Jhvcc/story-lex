# StoryLex MVP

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

## API Endpoints

- `POST /api/story/generate`
- `POST /api/learn/submit`
- `GET /api/review/today?wordbookId=wb_001`
- `GET /api/wordbooks`
- `POST /api/story/feedback`
- `GET /api/story/:id/feedback-trace`

## Pages

- `/zh` and `/en` localized dashboard
- `/zh/generate`, `/en/generate`
- `/zh/story/:id`, `/en/story/:id`
- `/zh/review`, `/en/review`
- `/zh/progress`, `/en/progress`

## Quick Start

1. Configure environment:

```bash
cp .env.example .env
```

Set your `ZHIPU_API_KEY` in `.env` before generating stories with real model calls.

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

- MVP uses single user mode (`SEED_USER_ID`) and does not include authentication.
- For production, replace seed-only assumptions with real user identity and authorization.
- Feedback trace is queryable by story id via `/api/story/:id/feedback-trace`.
- Zhipu is supported via `LLM_PROVIDER=zhipu`, `LLM_MODEL=glm-4-flash` (or another GLM model), and `ZHIPU_API_KEY`.
