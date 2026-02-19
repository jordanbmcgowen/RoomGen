// Cloudflare Pages Function: /api/pinterest/boards
// Proxies requests to Pinterest API v5 for user boards and board pins

const PINTEREST_API = 'https://api.pinterest.com/v5';

function corsHeaders(origin: string | null): Record<string, string> {
    return {
          'Access-Control-Allow-Origin': origin || '*',
          'Access-Control-Allow-Methods': 'GET,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type,Authorization',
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
    const boardId = url.searchParams.get('board_id');
    const pageSize = url.searchParams.get('page_size') || '25';
    const bookmark = url.searchParams.get('bookmark') || '';

    if (!accessToken) {
          return Response.json({ error: 'Missing access token' }, { status: 401, headers });
    }

    try {
          let apiUrl: string;
          if (boardId) {
                  // Fetch pins for a specific board
            apiUrl = `${PINTEREST_API}/boards/${boardId}/pins?page_size=${pageSize}`;
                  if (bookmark) apiUrl += `&bookmark=${encodeURIComponent(bookmark)}`;
          } else {
                  // Fetch user's boards
            apiUrl = `${PINTEREST_API}/boards?page_size=${pageSize}&privacy=ALL`;
                  if (bookmark) apiUrl += `&bookmark=${encodeURIComponent(bookmark)}`;
          }

      const pinterestRes = await fetch(apiUrl, {
              headers: {
                        Authorization: `Bearer ${accessToken}`,
                        'Content-Type': 'application/json',
              },
      });

      if (!pinterestRes.ok) {
              const errText = await pinterestRes.text();
              return Response.json(
                { error: `Pinterest API error (${pinterestRes.status}): ${errText}` },
                { status: pinterestRes.status, headers }
                      );
      }

      const data = await pinterestRes.json();
          return Response.json(data, { status: 200, headers });
    } catch (err: any) {
          return Response.json({ error: err.message || 'Failed to fetch from Pinterest' }, { status: 500, headers });
    }
};
