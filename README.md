# Twiggy Genie

Twiggy Genie is an AI-powered food ordering project for the India AI Open Round 2. The workspace contains a Next.js frontend, an Express backend, and shared TypeScript schemas. See [project progress](PROGRESS.md) for implementation and verification status.

## Local setup

Use Node.js 24, npm, and Docker Compose. Copy `.env.example` to `.env` at the repository root. Run the command below and paste its output into `JWT_SECRET` in your local file. Compose binds PostgreSQL to loopback on port 55432. If you set `POSTGRES_HOST_PORT` for Compose, set the same port in `DATABASE_URL`.

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm ci
docker compose up -d --wait postgres
npm run db:migrate
```

Download the [organizer's dataset archive](https://d2ufls9ug2ki79.cloudfront.net/uploaded/1797832421911-twiggy_genie_v1.zip) and extract it under `data/` so `data/twiggy_genie_v1/restaurants.json` exists. The loader uses JSON, preserves organizer IDs, converts rupees to integer paise, and imports the catalog in one transaction. The sample intents are validated alongside the catalog and remain available from the supplied file for evaluation.

```sh
npm run dataset:validate
npm run db:seed
npm run dev:api
```

Run `npm run dev:web` in a second terminal. The web workspace runs at <http://localhost:3000> and the API health route at <http://localhost:4000/health>. A PowerShell environment that blocks `npm.ps1` can use `npm.cmd`.

| Variable | Purpose |
| --- | --- |
| `NODE_ENV` | Backend runtime environment |
| `PORT` | Express listener port |
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Backend JWT signing secret, minimum 32 characters |
| `FRONTEND_ORIGIN` | Exact browser origin allowed by backend CORS |
| `NEXT_PUBLIC_API_URL` | Public API base URL for frontend integration |
| `GEMINI_API_KEY`, `GROQ_API_KEY` | Optional during foundation work. Gemini is planned for the agent and Groq for fallback. |

## Foundation checks

```sh
npm run lint
npm run typecheck
npm run test
npm run build
```
