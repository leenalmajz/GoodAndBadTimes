# Good and Bad Times

A self-care web app (PWA) for hard moments, used together with a support buddy.

**Stack:** React + Vite + TypeScript · vite-plugin-pwa · Supabase (Postgres, Auth, Storage, Edge Functions) · Vercel hosting

## How deploys work

| What | Trigger | Where |
|---|---|---|
| Web app | push / merge to `main` | Vercel production (Git integration) |
| Web app preview | push to any other branch / PR | Vercel preview URL |
| DB migrations + edge functions | merge to `main` touching `supabase/**` | `.github/workflows/supabase-deploy.yml` |
| Lint + build check | every PR and push to `main` | `.github/workflows/ci.yml` |

## Local development

```bash
npm install
npm run db:start          # local Supabase in Docker; prints API URL + anon key
cp .env.example .env.local  # paste the anon key in
npm run dev               # http://localhost:5173
```

Database changes: `npm run db:new <name>` → edit the SQL in `supabase/migrations/` → `npm run db:reset` to apply locally → merge to `main` to apply in production.

## One-time setup

1. **Supabase:** create a project at supabase.com, then `npx supabase login` and `npx supabase link --project-ref <ref>`.
2. **GitHub secrets** (used by the deploy workflow):
   ```bash
   gh secret set SUPABASE_ACCESS_TOKEN   # supabase.com → Account → Access Tokens
   gh secret set SUPABASE_DB_PASSWORD    # the password chosen when creating the project
   gh secret set SUPABASE_PROJECT_ID     # the project ref
   ```
3. **Vercel:** `vercel login`, `vercel link`, `vercel git connect`, then add env vars:
   ```bash
   vercel env add VITE_SUPABASE_URL production
   vercel env add VITE_SUPABASE_ANON_KEY production
   ```

## Install on a phone

- **iPhone:** open the URL in Safari → Share → Add to Home Screen (push works only from the home-screen app, iOS 16.4+).
- **Android:** open in Chrome → Install app.
