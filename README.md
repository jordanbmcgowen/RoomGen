<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1q7HM7VaSMkOgmcVOwKmzkLvGi4os34qK

## AI generation pipeline

- **Generation model:** `gemini-3-pro-image` (Nano Banana Pro) — Google's studio-quality image model, rendering at a user-selectable 1K / 2K / 4K resolution with the closest supported aspect ratio auto-matched to the uploaded room photo.
- **Verification model:** `gemini-3.5-flash` — every render is QA-scored with a structured-output check for structural integrity (walls, windows, doors, camera angle), furniture fidelity, and photorealism.
- **Retry loop:** failed checks feed the verifier's concrete issues back into the next attempt's prompt (up to 3 attempts); if no attempt passes, the highest-scoring render is returned instead of the last one.

## Run Locally

**Prerequisites:** Node.js

1. Install dependencies:
   `npm install`
2. Configure environment variables in `.env.local`.
3. Run the app:
   `npm run dev`

## Environment variables

| Variable | Required | Visibility | Where it must live | Purpose |
| --- | --- | --- | --- | --- |
| `GEMINI_API_KEY` | Yes | Client-visible | Vite env (`.env.local`) | Used by the frontend Gemini generation flow. |
| `PINTEREST_API_KEY` | Yes (for Pinterest search) | **Server-only** | Server runtime env (`.env.local` for Vite middleware and serverless runtime secrets in deployment) | Used by `/api/pinterest/search` to call Pinterest securely. |
| `PINTEREST_API_BASE_URL` | No | Server-only | Server runtime env | Override Pinterest API base URL (default: `https://api.pinterest.com/v5`). |
| `PINTEREST_ALLOWED_ORIGINS` | No | Server-only | Server runtime env | Comma-separated CORS allowlist for the Pinterest endpoint. Leave unset to allow all origins. |
| `GOOGLE_CLIENT_ID` | Only for Google Photos OAuth | Public identifier | Server runtime env for callback exchange | OAuth client identifier used during the Google callback token exchange. |
| `GOOGLE_CLIENT_SECRET` | Only for Google Photos OAuth | **Server-only** | Server runtime env | Secret used by `/api/google/callback` to exchange the OAuth code for a token. |
| `PINTEREST_APP_ID` | Only for Pinterest OAuth | Public identifier | Server/runtime config | OAuth app identifier. Public app/client IDs are safe to expose. |
| `PINTEREST_APP_SECRET` | Only for Pinterest OAuth | **Server-only** | Server runtime env | Secret used by `/api/pinterest/callback` to exchange the OAuth code for a token. |

### Example `.env.local`

```bash
# Client-visible (bundled by Vite)
GEMINI_API_KEY=your_gemini_key_here

# Server-only (used in API endpoint)
PINTEREST_API_KEY=your_pinterest_access_token_here
PINTEREST_ALLOWED_ORIGINS=http://localhost:3000
# PINTEREST_API_BASE_URL=https://api.pinterest.com/v5
```

You can also copy `.env.example` to `.env.local` and fill in placeholders.

## Public repo readiness notes

- No API keys, access tokens, private keys, or client secrets should ever be committed to the repository. The repo now ignores `.env`, `.env.*`, and Cloudflare-style `.dev.vars` files by default.
- `GEMINI_API_KEY` is intentionally **client-visible** in this app design because Vite injects it into the frontend bundle. Treat it as a browser-exposed key and lock it down using provider-side restrictions and quotas before publishing the repository.
- OAuth app/client IDs such as Pinterest app IDs or Google client IDs are identifiers, not secrets. Their matching client secrets and access tokens must remain server-only.
- This app stores short-lived user OAuth access tokens in the browser's `localStorage` so the user can browse their own Pinterest boards and Google Photos selections. That is not a source-code leak, but you should still review your CSP/XSS posture before production deployment.
- Before making the repository public, rotate any real credentials that may ever have been used during development and confirm your deployment platform stores secrets only in its runtime secret manager.
