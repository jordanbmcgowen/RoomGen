# Plan: Add "Connect to Google Photos" Button

## Overview

Mirror the Pinterest OAuth integration — same popup-based OAuth 2.0 flow, same
albums-then-photos two-level browse UI, same add-to-inspiration-images result.

---

## Part 1: What YOU Need to Do (Google Cloud Console + Cloudflare)

### Step A — Create a Google Cloud project & enable the API

1. Go to https://console.cloud.google.com/
2. Create a new project (e.g. "RoomGen")
3. In the left menu → **APIs & Services → Library**
4. Search for **"Photos Library API"** and click **Enable**

### Step B — Configure the OAuth consent screen

1. **APIs & Services → OAuth consent screen**
2. Choose **External** (so any Google user can log in)
3. Fill in App name, support email, and developer email
4. Under **Scopes**, add:
   - `https://www.googleapis.com/auth/photoslibrary.readonly`
5. Add yourself (and any testers) under **Test users** — until the app is
   published, only listed test users can log in
6. Save and continue

### Step C — Create OAuth 2.0 credentials

1. **APIs & Services → Credentials → Create Credentials → OAuth client ID**
2. Application type: **Web application**
3. Name it anything (e.g. "RoomGen Web")
4. Under **Authorized redirect URIs**, add **both**:
   - `https://<your-cloudflare-pages-domain>/api/google/callback`
   - `http://localhost:5173/api/google/callback` (for local dev)
5. Click **Create** — copy the **Client ID** and **Client Secret**

### Step D — Add environment variables in Cloudflare Pages

1. Cloudflare dashboard → your Pages project → **Settings → Environment variables**
2. Add (for both Production and Preview):
   - `GOOGLE_CLIENT_ID` = the Client ID from Step C
   - `GOOGLE_CLIENT_SECRET` = the Client Secret from Step C
3. Redeploy (or the next deploy will pick them up automatically)

### Step E — Paste the Client ID into App.tsx

After running the implementation, find this line in `App.tsx`:
```ts
const GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID_HERE';
```
Replace with your actual Client ID from Step C (it's safe to put in frontend
code — only the secret must stay server-side).

---

## Part 2: Code Changes

### New file 1: `services/googlePhotosService.ts`

Mirrors `pinterestService.ts`. Contains:

- Types: `GoogleAlbum`, `GooglePhoto`
- Token helpers: `getGooglePhotosToken`, `setGooglePhotosToken`,
  `clearGooglePhotosToken`, `isGooglePhotosConnected`
  - Token expiry is **1 hour** (Google access tokens are short-lived)
- `startGooglePhotosOAuth(clientId)` — opens popup to Google's OAuth endpoint
  - Redirect URI: `${origin}/api/google/callback`
  - Scope: `https://www.googleapis.com/auth/photoslibrary.readonly`
  - Response type: `code`
  - Same popup + `postMessage` pattern as Pinterest
- `fetchGoogleAlbums(pageSize?, pageToken?)` — proxies through `/api/google/albums`
- `fetchAlbumPhotos(albumId, pageSize?, pageToken?)` — proxies through `/api/google/albums?album_id=...`

Image URL note: Google Photos `baseUrl` must have a size suffix appended:
- Thumbnail: `${photo.baseUrl}=w400-h400-c` (crop to square)
- Full: `${photo.baseUrl}=w1200`

### New file 2: `functions/api/google/callback.ts`

Cloudflare Pages Function — same pattern as `functions/api/pinterest/callback.ts`.

- Reads `code` and `error` from query params
- Exchanges code at `https://oauth2.googleapis.com/token` with:
  - `client_id` = `context.env.GOOGLE_CLIENT_ID`
  - `client_secret` = `context.env.GOOGLE_CLIENT_SECRET`
  - `redirect_uri` = `${url.origin}/api/google/callback`
  - `grant_type` = `authorization_code`
- Returns HTML that does `window.opener.postMessage(...)` with `access_token`
  and `expires_in`, then `window.close()` — identical pattern to Pinterest

### New file 3: `functions/api/google/albums.ts`

Cloudflare Pages Function — same pattern as `functions/api/pinterest/boards.ts`.

- Reads `Authorization: Bearer <token>` header
- If no `album_id` param: `GET https://photoslibrary.googleapis.com/v1/albums?pageSize=50`
- If `album_id` param: `POST https://photoslibrary.googleapis.com/v1/mediaItems:search`
  with body `{ albumId, pageSize: 50 }` (Google Photos requires a POST for
  media item searches, unlike Pinterest's GET)
- Returns JSON; includes CORS headers

### Modified file: `App.tsx`

**State variables to add** (alongside the existing Pinterest state):
```ts
const [googlePhotosConnected, setGooglePhotosConnected] = useState(() => isGooglePhotosConnected());
const [googleAlbums, setGoogleAlbums] = useState<GoogleAlbum[]>([]);
const [googleAlbumPhotos, setGoogleAlbumPhotos] = useState<GooglePhoto[]>([]);
const [selectedGoogleAlbumId, setSelectedGoogleAlbumId] = useState<string | null>(null);
const [selectedGoogleAlbumTitle, setSelectedGoogleAlbumTitle] = useState('');
const [isLoadingAlbums, setIsLoadingAlbums] = useState(false);
const [isLoadingGooglePhotos, setIsLoadingGooglePhotos] = useState(false);
const GOOGLE_CLIENT_ID = 'YOUR_GOOGLE_CLIENT_ID_HERE';
```

**Handlers to add**:
- `handleConnectGooglePhotos` — calls `startGooglePhotosOAuth`, stores token,
  loads albums
- `handleDisconnectGooglePhotos` — clears token, resets state
- `handleSelectGoogleAlbum(albumId, title)` — loads photos for an album
- `handleBackToGoogleAlbums` — returns to album list
- `handleAddGooglePhoto(photo)` — converts photo URL to an `UploadedImage`
  and adds it to `inspirationImages` (same as `handleAddBoardPin`)

**UI changes in Step 2 section**:
1. Add a "Google Photos Connected" status bar (like the Pinterest one) that
   shows when `googlePhotosConnected` is true, with a Disconnect button
2. Add the albums grid (like the boards grid)
3. Add the photos grid inside an album (like the pins grid)
4. Add a "Connect Google Photos" button in the `grid grid-cols-1 sm:grid-cols-3`
   row next to the existing Pinterest button — Google Photos blue (`#1a73e8`)
   with the Google Photos icon (multicolored pinwheel SVG)

The two connect buttons will sit side by side (both hidden once connected).

---

## Key Differences vs Pinterest

| | Pinterest | Google Photos |
|---|---|---|
| Token expiry | 30 days | 1 hour |
| Media items endpoint | GET with Bearer | POST for search |
| Image URLs | Full URL from API | `baseUrl` + size suffix |
| Pagination | `bookmark` string | `pageToken` string |
| API host | api.pinterest.com | photoslibrary.googleapis.com |
| Token exchange | Basic auth (id:secret) | POST body params |
| Image proxy needed? | Yes (CORS from pinimg.com) | No (Google serves images without CORS issues) |

---

## File Summary

| Action | File |
|---|---|
| **Create** | `services/googlePhotosService.ts` |
| **Create** | `functions/api/google/callback.ts` |
| **Create** | `functions/api/google/albums.ts` |
| **Modify** | `App.tsx` (state, handlers, UI) |
