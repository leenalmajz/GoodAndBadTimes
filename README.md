# Good and Bad Times

A self-care web app (PWA) for hard moments, used together with a support buddy.

**Stack:** React + Vite + TypeScript · vite-plugin-pwa · Convex (database, auth, file storage, scheduled jobs) · Vercel hosting

## How deploys work

| What | Trigger | Where |
|---|---|---|
| Web app + Convex functions | push / merge to `main` | Vercel production. Its build runs `npx convex deploy`, which pushes the backend first |
| Web app preview | push to any other branch / PR | Vercel preview URL (frontend only, unless a Convex preview deploy key is set) |
| Lint + typecheck + build | every PR and push to `main` | `.github/workflows/ci.yml` |

## Local development

```bash
npm install
npx convex dev   # first run: log in + create the project; writes .env.local; keep it running
npm run dev      # in a second terminal → http://localhost:5173
```

Backend code lives in `convex/`. `npx convex dev` pushes every change to your dev deployment instantly. Commit `convex/_generated/`.

## One-time setup

1. **Convex:** `npx convex login`, then `npx convex dev` and pick "create a new project".
2. **Production deploy key:** Convex dashboard → your project → Production deployment → Settings → *Generate Production Deploy Key* (with the `deployment:deploy` permission).
3. **Vercel:**
   ```bash
   vercel login
   vercel link
   vercel git connect
   vercel env add CONVEX_DEPLOY_KEY production   # paste the key from step 2
   ```
   The build command is already set in `vercel.json`.
4. **Passkey sign-in in production:** passkeys are tied to the domain, so the production Convex deployment needs:
   ```bash
   npx convex env set --prod PASSKEY_RP_ID good-and-bad-times.vercel.app
   npx convex env set --prod PASSKEY_ORIGIN https://good-and-bad-times.vercel.app
   ```
   Locally nothing is needed (defaults to `localhost:5173`). Vercel preview URLs can't sign in, because each has its own domain; test sign-in locally or in production.

## Support buddy alerts (Web Push)

Holding the purple corn sends a push notification to every phone where an accepted buddy turned on alerts
(Buddies → *Alerts on this phone*). Each Convex deployment needs its own VAPID keys:

```bash
npx web-push generate-vapid-keys            # prints a public and a private key
npx convex env set VAPID_PUBLIC_KEY <public>        # add --prod for production
npx convex env set VAPID_PRIVATE_KEY <private>
npx convex env set VAPID_SUBJECT https://good-and-bad-times.vercel.app
```

Without them the app still works, but the corn's status sheet says alerts aren't set up. On iPhone, a buddy must
add the app to the Home Screen before alerts can be turned on. iOS plays the normal notification sound and won't
break through silent mode.

## Install on a phone

- **iPhone:** open the URL in Safari → Share → Add to Home Screen (push works only from the home-screen app, iOS 16.4+).
- **Android:** open in Chrome → Install app.
