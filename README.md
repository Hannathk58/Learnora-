# Class Avenue — Tutoring Marketplace

Students and parents find tutors, request classes and message them. Tutors apply to student requirements for free.
The owner gets a private **Admin** page to track who joined, who got work and classes, payments and problems.

## What is inside
- `artifacts/learnora` — the website (React + Vite)
- `artifacts/api-server` — the server (Express). In production it also serves the website, so **one free service runs everything**
- `lib/db` — database tables (PostgreSQL)

## Put it online for free (about 20 minutes)

You need four free accounts: **GitHub**, **Neon** (database), **Clerk** (login), **Render** (hosting).

1. **GitHub** — create a new repository and upload this folder's contents.
2. **Neon** (neon.tech) — create a project, copy the **connection string** (starts with `postgresql://`).
3. **Clerk** (clerk.com) — create an application (enable Email). Copy the **Publishable key** (`pk_…`) and **Secret key** (`sk_…`).
4. **Render** (render.com) — New → **Blueprint** → pick your GitHub repo (it reads `render.yaml`). Fill in the variables:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Neon connection string |
   | `CLERK_PUBLISHABLE_KEY` and `VITE_CLERK_PUBLISHABLE_KEY` | the same Clerk `pk_…` key (both) |
   | `CLERK_SECRET_KEY` | Clerk `sk_…` key |
   | `ADMIN_EMAILS` | **your own e-mail** — only this login can open the Admin page |
   | `VITE_CONTACT_PHONE`, `VITE_CONTACT_EMAIL`, `VITE_CONTACT_WHATSAPP`, `VITE_CONTACT_INSTAGRAM` | your contact details (WhatsApp = digits with country code, e.g. `919876543210`; Instagram = handle without @) |

5. Deploy. When it finishes, open your Render link, **sign up with the same e-mail you put in `ADMIN_EMAILS`**, and an **Admin** button appears in the top bar (nobody else ever sees it).

`.env.example` lists every variable. To run on your own computer: install Node 22 + pnpm, copy `.env.example` to `.env`, then
`pnpm install`, `pnpm --filter @workspace/db run push`, `pnpm --filter @workspace/learnora run build`, `pnpm --filter @workspace/api-server run build`, `node artifacts/api-server/dist/index.mjs`.

## Good to know about the free plans
- Render's free service **sleeps after ~15 minutes without visitors**; the first visit afterwards takes about a minute to wake.
- Clerk's test keys work on any web address but show a small "Development mode" notice. Real (production) Clerk keys need a web address that you own, which costs money. The free plan is fine for testing and early users.
- Neon's free database is small but enough to start.
- Payments are **recorded by the owner** on the Admin page (5% to Class Avenue, 95% to the tutor). No online payment gateway is connected.

## Where to change things
- Contact details: environment variables above, or `artifacts/learnora/src/lib/site.ts`
- Teaching hours needed for the Experience Certificate: `certificateHours` in `site.ts` (and `account.ts` on the server, currently 100)
- Colors and design: `artifacts/learnora/src/index.css`
- Starter subjects: `artifacts/api-server/src/lib/seed.ts`
