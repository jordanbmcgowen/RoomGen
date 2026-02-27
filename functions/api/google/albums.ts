// Cloudflare Pages Function: /api/google/albums
// Proxies requests to Google Photos Library API for albums and media items

const GOOGLE_PHOTOS_API = 'https://photoslibrary.googleapis.com/v1';

function corsHeaders(origin: string | null): Record<string, string> {
    return {
        'Access-Control-Allow-Origin': origin || '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '86400',
    };
}

export const onRequestOptions: PagesFunction = async (context) => {
    const origin = context.request.headers.get('Origin');
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
};

export const onRequestGet: PagesFunction = async (context) => {
    const origin = context.request.headers.get('Origin');
    const headers = corsHeaders(origin);
    const url = new URL(context.request.url);
    const accessToken = context.request.headers.get('Authorization')?.replace('Bearer ', '');
    const albumId = url.searchParams.get('album_id');
    const pageSize = url.searchParams.get('page_size') || '50';
    const pageToken = url.searchParams.get('page_token') || '';

    if (!accessToken) {
        return Response.json({ error: 'Missing access token' }, { status: 401, headers });
    }

    try {
        let googleRes: Response;

        const allRecent = url.searchParams.get('all') === 'true';

        if (albumId) {
            // Fetch media items for a specific album (Google requires POST for this)
            const body: Record<string, any> = { albumId, pageSize: parseInt(pageSize, 10) };
            if (pageToken) body.pageToken = pageToken;

            googleRes = await fetch(`${GOOGLE_PHOTOS_API}/mediaItems:search`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });
        } else if (allRecent) {
            // Fetch recent photos via mediaItems:search (GET /mediaItems was deprecated in 2024)
            const body: Record<string, any> = {
                pageSize: parseInt(pageSize, 10),
                filters: {
                    dateFilter: {
                        ranges: [{ startDate: { year: 2000, month: 1, day: 1 }, endDate: { year: 2099, month: 12, day: 31 } }],
                    },
                },
            };
            if (pageToken) body.pageToken = pageToken;

            googleRes = await fetch(`${GOOGLE_PHOTOS_API}/mediaItems:search`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });
        } else {
            // Fetch user's manually-created albums
            let apiUrl = `${GOOGLE_PHOTOS_API}/albums?pageSize=${pageSize}`;
            if (pageToken) apiUrl += `&pageToken=${encodeURIComponent(pageToken)}`;

            googleRes = await fetch(apiUrl, {
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
            });
        }

        if (!googleRes.ok) {
            const errText = await googleRes.text();
            return Response.json(
                { error: `Google Photos API error (${googleRes.status}): ${errText}` },
                { status: googleRes.status, headers }
            );
        }

        const data = await googleRes.json();
        return Response.json(data, { status: 200, headers });
    } catch (err: any) {
        return Response.json({ error: err.message || 'Failed to fetch from Google Photos' }, { status: 500, headers });
    }
};
