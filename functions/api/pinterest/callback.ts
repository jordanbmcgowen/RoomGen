// Cloudflare Pages Function: /api/pinterest/callback
// Exchanges the OAuth authorization code for an access token

interface Env {
    PINTEREST_APP_ID: string;
    PINTEREST_APP_SECRET: string;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
    const url = new URL(context.request.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const error = url.searchParams.get('error');

    if (error || !code) {
          return new Response(buildCallbackHTML(null, error || 'Authorization was denied.'), {
                  headers: { 'Content-Type': 'text/html' },
          });
    }

    const appId = context.env.PINTEREST_APP_ID;
    const appSecret = context.env.PINTEREST_APP_SECRET;
    const redirectUri = `${url.origin}/api/pinterest/callback`;
    const credentials = btoa(`${appId}:${appSecret}`);

    try {
          const tokenResponse = await fetch('https://api.pinterest.com/v5/oauth/token', {
                  method: 'POST',
                  headers: {
                            Authorization: `Basic ${credentials}`,
                            'Content-Type': 'application/x-www-form-urlencoded',
                  },
                  body: new URLSearchParams({
                            grant_type: 'authorization_code',
                            code,
                            redirect_uri: redirectUri,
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
      ? JSON.stringify({ success: true, access_token: tokenData.access_token, expires_in: tokenData.expires_in })
          : JSON.stringify({ success: false, error: error || 'Unknown error' });

  return `<!DOCTYPE html><html><head><title>Pinterest Auth</title></head><body>
  <script>
    window.opener && window.opener.postMessage(${JSON.stringify(payload)}, window.location.origin);
      window.close();
      </script>
      <p>Connecting to Pinterest... This window should close automatically.</p>
      </body></html>`;
}
