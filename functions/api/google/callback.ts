// Cloudflare Pages Function: /api/google/callback
// Exchanges the OAuth authorization code for a Google access token

interface Env {
    GOOGLE_CLIENT_ID: string;
    GOOGLE_CLIENT_SECRET: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
    const url = new URL(context.request.url);
    const code = url.searchParams.get('code');
    const error = url.searchParams.get('error');

    if (error || !code) {
        return new Response(buildCallbackHTML(null, error || 'Authorization was denied.'), {
            headers: { 'Content-Type': 'text/html' },
        });
    }

    const clientId = context.env.GOOGLE_CLIENT_ID;
    const clientSecret = context.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = `${url.origin}/api/google/callback`;

    try {
        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({
                code,
                client_id: clientId,
                client_secret: clientSecret,
                redirect_uri: redirectUri,
                grant_type: 'authorization_code',
            }).toString(),
        });

        if (!tokenResponse.ok) {
            const errBody = await tokenResponse.text();
            return new Response(buildCallbackHTML(null, `Token exchange failed (${tokenResponse.status}): ${errBody}`), {
                headers: { 'Content-Type': 'text/html' },
            });
        }

        const tokenData: any = await tokenResponse.json();
        return new Response(buildCallbackHTML(tokenData, null), {
            headers: { 'Content-Type': 'text/html' },
        });
    } catch (err: any) {
        return new Response(buildCallbackHTML(null, err.message || 'Token exchange failed.'), {
            headers: { 'Content-Type': 'text/html' },
        });
    }
};

function buildCallbackHTML(tokenData: any | null, error: string | null): string {
    const payload = tokenData
        ? JSON.stringify({ success: true, access_token: tokenData.access_token, expires_in: tokenData.expires_in, scope: tokenData.scope || '' })
        : JSON.stringify({ success: false, error: error || 'Unknown error' });

    return `<!DOCTYPE html><html><head><title>Google Photos Auth</title></head><body>
<script>
  window.opener && window.opener.postMessage(${JSON.stringify(payload)}, window.location.origin);
  window.close();
</script>
<p>Connecting to Google Photos... This window should close automatically.</p>
</body></html>`;
}
