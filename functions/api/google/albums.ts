// Cloudflare Pages Function: /api/google/albums
// Proxies requests to the Google Photos Picker API

const PICKER_API = 'https://photospicker.googleapis.com/v1';

function corsHeaders(origin: string | null): Record<string, string> {
      return {
              'Access-Control-Allow-Origin': origin || '*',
              'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
              'Access-Control-Allow-Headers': 'Authorization, Content-Type',
              'Access-Control-Max-Age': '86400',
      };
}

export const onRequestOptions: PagesFunction = async (context) => {
                    const origin = context.request.headers.get('Origin');
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
};

// POST /api/google/albums              -> create a new picker session
// GET  /api/google/albums?session_id=x -> poll session status
// GET  /api/google/albums?session_id=x&list=true -> list selected media items
// DELETE /api/google/albums?session_id=x -> delete session
export const onRequestPost: PagesFunction = async (context) => {
      const origin = context.request.headers.get('Origin');
      const headers = corsHeaders(origin);
      const accessToken = context.request.headers.get('Authorization')?.replace('Bearer ', '');

      if (!accessToken) {
              return Response.json({ error: 'Missing access token' }, { status: 401, headers });
      }

      try {
              const googleRes = await fetch(`${PICKER_API}/sessions`, {
                        method: 'POST',
                        headers: {
                                    Authorization: `Bearer ${accessToken}`,
                                    'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({}),
              });

        if (!googleRes.ok) {
                  const errText = await googleRes.text();
                  return Response.json(
                      { error: `Picker API error (${googleRes.status}): ${errText}` },
                      { status: googleRes.status, headers }
                            );
        }

        const data = await googleRes.json();
              return Response.json(data, { status: 200, headers });
      } catch (err: any) {
              return Response.json({ error: err.message || 'Failed to create picker session' }, { status: 500, headers });
      }
};

export const onRequestGet: PagesFunction = async (context) => {
      const origin = context.request.headers.get('Origin');
      const headers = corsHeaders(origin);
      const url = new URL(context.request.url);
      const accessToken = context.request.headers.get('Authorization')?.replace('Bearer ', '');
      const sessionId = url.searchParams.get('session_id');
      const listItems = url.searchParams.get('list') === 'true';

      if (!accessToken) {
              return Response.json({ error: 'Missing access token' }, { status: 401, headers });
      }
      if (!sessionId) {
              return Response.json({ error: 'Missing session_id' }, { status: 400, headers });
      }

      try {
              let apiUrl: string;
              if (listItems) {
                        apiUrl = `${PICKER_API}/mediaItems?sessionId=${encodeURIComponent(sessionId)}`;
              } else {
                        apiUrl = `${PICKER_API}/sessions/${encodeURIComponent(sessionId)}`;
              }

        const googleRes = await fetch(apiUrl, {
                  headers: { Authorization: `Bearer ${accessToken}` },
        });

        if (!googleRes.ok) {
                  const errText = await googleRes.text();
                  return Response.json(
                      { error: `Picker API error (${googleRes.status}): ${errText}` },
                      { status: googleRes.status, headers }
                            );
        }

        const data = await googleRes.json();
              return Response.json(data, { status: 200, headers });
      } catch (err: any) {
              return Response.json({ error: err.message || 'Failed to fetch from Picker API' }, { status: 500, headers });
      }
};

export const onRequestDelete: PagesFunction = async (context) => {
      const origin = context.request.headers.get('Origin');
      const headers = corsHeaders(origin);
      const url = new URL(context.request.url);
      const accessToken = context.request.headers.get('Authorization')?.replace('Bearer ', '');
      const sessionId = url.searchParams.get('session_id');

      if (!accessToken || !sessionId) {
              return Response.json({ error: 'Missing token or session_id' }, { status: 400, headers });
      }

      try {
              await fetch(`${PICKER_API}/sessions/${encodeURIComponent(sessionId)}`, {
                        method: 'DELETE',
                        headers: { Authorization: `Bearer ${accessToken}` },
              });
              return Response.json({ success: true }, { status: 200, headers });
      } catch (err: any) {
              return Response.json({ error: err.message }, { status: 500, headers });
      }
};
