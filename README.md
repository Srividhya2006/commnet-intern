# Atlas PM (Commnet PM)

Production-oriented project management workspace: planning, Kanban, Gantt timeline, risks, change requests, and executive reporting. Built with React (Vite), Express, and Supabase.

## Architecture

| Layer | Stack |
|-------|--------|
| Frontend | React 18, Vite, Supabase Auth |
| API | Express (`backend/server.js`) — JWT-validated BFF to Supabase |
| Database | PostgreSQL via Supabase with Row Level Security |

Each user owns their projects (`projects.user_id`). Tasks, risks, and change requests are scoped through project ownership. Team members are shared read/write for authenticated users (assignee pool).

## Prerequisites

- Node.js 18+
- A [Supabase](https://supabase.com) project with Auth enabled (email/password)

## Database setup

1. In the Supabase SQL Editor, run `supabase-schema.sql` for a **new** database.
2. For an **existing** database, run `supabase-production-migration.sql` instead (adds `user_id` + RLS without dropping data).
3. If upgrading from legacy Kanban statuses, also run `supabase-kanban-status-migration.sql`.

## Local development

### Backend

```bash
cd backend
cp .env.example .env
# Fill SUPABASE_URL and SUPABASE_ANON_KEY from Supabase → Settings → API
npm install
npm run dev
```

API listens on `http://localhost:8000`.

### Frontend

```bash
cd frontend
cp .env.example .env
# Match Supabase keys; VITE_API_BASE_URL=http://localhost:8000/api
npm install
npm run dev
```

Open `http://localhost:5173`. Sign up, create a project, and add tasks/team from the UI.

The Vite dev server proxies `/api` to the backend when `VITE_API_BASE_URL=/api`.

## Production deployment

### Environment

**Backend** (`backend/.env`):

| Variable | Description |
|----------|-------------|
| `NODE_ENV` | `production` |
| `PORT` | e.g. `8000` |
| `CORS_ORIGIN` | Frontend URL(s), comma-separated |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | Anon/public key |

**Frontend** (set at **build** time):

| Variable | Description |
|----------|-------------|
| `VITE_API_BASE_URL` | Public API URL, e.g. `https://api.example.com/api` |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Anon key |
| `VITE_BASE_PATH` | Optional asset base (`/` or `/Commnet-PM/` for GitHub Pages) |

```bash
cd frontend
npm run build
# Serve the dist/ folder with any static host (Vercel, Netlify, S3, etc.)
```

Deploy the backend to any Node host (Railway, Render, Fly.io, VPS). Ensure HTTPS and that `CORS_ORIGIN` matches your frontend origin.

### Security checklist

- [ ] RLS enabled (via schema or migration)
- [ ] Never commit `.env` files
- [ ] Do not use the Supabase **service role** key in the frontend or this API
- [ ] Set `CORS_ORIGIN` to your real frontend domain(s)
- [ ] Configure Supabase Auth (email confirmation, password policy) in the dashboard
- [ ] Wire a real email provider before enabling report sending (currently returns 501)

## API overview

All routes except `GET /api/health` require `Authorization: Bearer <supabase_access_token>`.

| Resource | Endpoints |
|----------|-----------|
| Projects | `GET/POST /api/projects`, `PUT/DELETE /api/projects/:id` |
| Team | `GET/POST /api/team`, `PUT/DELETE /api/team/:id` |
| Tasks | `GET/POST /api/tasks`, `PUT/DELETE /api/tasks/:id` |
| Risks | `GET/POST /api/risks`, `PUT/DELETE /api/risks/:id` |
| Change requests | `GET/POST /api/change-requests`, `PUT/DELETE /api/change-requests/:id` |

PUT bodies are allowlisted per resource. Invalid enums and UUIDs return `400`.

## Project phases & task status

**Phases** (DB + UI): `initiation`, `planning`, `execution`, `closure`

**Kanban statuses**: `outdated`, `next`, `review`, `done`, `present`

## Scripts

| Location | Command | Purpose |
|----------|---------|---------|
| `backend/` | `npm run dev` | API with nodemon |
| `backend/` | `npm start` | Production API |
| `frontend/` | `npm run dev` | Vite dev server |
| `frontend/` | `npm run build` | Production build → `dist/` |
| `frontend/` | `npm run deploy` | Build + gh-pages (set `VITE_BASE_PATH=/Commnet-PM/`) |

## License

ISC
