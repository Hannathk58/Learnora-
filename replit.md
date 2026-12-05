# Learnora — Tutoring Marketplace

Tutoring marketplace for India: students/parents find tutors, request classes and message them; tutors apply free; the owner tracks everything on a private Admin page.
See README.md for setup and free hosting.

## Run & Operate
- `pnpm --filter @workspace/api-server run dev` — build and run the server (also serves the built website)
- `pnpm --filter @workspace/learnora run build` — build the website
- `pnpm --filter @workspace/db run push` — create/update database tables
- Env: see `.env.example` (DATABASE_URL, Clerk keys, ADMIN_EMAILS, contact details)

## Where things live
- Pages: `artifacts/learnora/src/pages/*` (home, tutors, requirements, profile, admin, info)
- Shared UI: `artifacts/learnora/src/components/kit.tsx`; site settings: `src/lib/site.ts`; design: `src/index.css`
- API routes: `artifacts/api-server/src/routes/*`; tables: `lib/db/src/schema/*`

## Product rules
- Tutor applications stay free. Platform fee is 5% (Learnora) / 95% (tutor).
- Tutor details are: Qualifications, Experience (optional), Others (each with "add more"), plus subjects, fee and teaching mode.
- Admin page is visible only to accounts listed in ADMIN_EMAILS (checked on the server too).
