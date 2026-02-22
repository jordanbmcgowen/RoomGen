// Cloudflare Pages Function: /api/pinterest/image
// Proxies Pinterest CDN images to avoid CORS restrictions during client-side fetch

function corsHeaders(origin: string | null): Record<string, string> {
    return {
        'Access-Control-Allow-Origin': origin || '*',
        'Access-Control-Allow-Methods': 'GET,OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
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
    const imageUrl = url.searchParams.get('url');

    if (!imageUrl) {
        return Response.json({ error: 'Missing url parameter' }, { status: 400, headers });
    }

    // Only allow Pinterest CDN URLs
    try {
        const parsed = new URL(imageUrl);
        if (!parsed.hostname.endsWith('pinimg.com')) {
            return Response.json({ error: 'Only Pinterest image URLs are allowed' }, { status: 403, headers });
        }
    } catch {
        return Response.json({ error: 'Invalid URL' }, { status: 400, headers });
    }

    try {
        const response = await fetch(imageUrl);
        if (!response.ok) {
            return Response.json(
                { error: `Failed to fetch image (${response.status})` },
                { status: response.status, headers }
            );
        }

        const contentType = response.headers.get('Content-Type') || 'image/jpeg';
        const body = await response.arrayBuffer();

        return new Response(body, {
            status: 200,
            headers: {
                ...headers,
                'Content-Type': contentType,
                'Cache-Control': 'public, max-age=86400',
            },
        });
    } catch (err: any) {
        return Response.json(
            { error: err.message || 'Failed to proxy image' },
            { status: 500, headers }
        );
    }
};
