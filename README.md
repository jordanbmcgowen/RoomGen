<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://github.com/user-attachments/assets/0aa67016-6eaf-458a-adb2-6e31a0763ed6" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/drive/1q7HM7VaSMkOgmcVOwKmzkLvGi4os34qK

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

### Example `.env.local`

```bash
# Client-visible (bundled by Vite)
GEMINI_API_KEY=your_gemini_key_here

# Server-only (used in API endpoint)
PINTEREST_API_KEY=your_pinterest_access_token_here
PINTEREST_ALLOWED_ORIGINS=http://localhost:3000
# PINTEREST_API_BASE_URL=https://api.pinterest.com/v5
```
