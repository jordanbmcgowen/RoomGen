import { clampPageSize, type PinterestPin, type PinterestProxySuccess } from './pinterestShared';

const PINTEREST_SEARCH_ENDPOINT = '/api/pinterest/search';
const PINTEREST_BOARDS_ENDPOINT = '/api/pinterest/boards';

export type { PinterestPin };

// --- Types for boards/pins ---
export interface PinterestBoard {
    id: string;
    name: string;
    description: string;
    pin_count: number;
    image_thumbnail_url?: string;
    privacy: string;
}

export interface PinterestBoardPin {
    id: string;
    title: string;
    description: string;
    imageUrl: string;
    link?: string;
}

// --- OAuth helpers ---
const PINTEREST_TOKEN_KEY = 'pinterest_access_token';
const PINTEREST_TOKEN_EXPIRY_KEY = 'pinterest_token_expiry';

export const getPinterestToken = (): string | null => {
    const token = localStorage.getItem(PINTEREST_TOKEN_KEY);
    const expiry = localStorage.getItem(PINTEREST_TOKEN_EXPIRY_KEY);
    if (!token || !expiry) return null;
    if (Date.now() > parseInt(expiry, 10)) {
          localStorage.removeItem(PINTEREST_TOKEN_KEY);
          localStorage.removeItem(PINTEREST_TOKEN_EXPIRY_KEY);
          return null;
    }
    return token;
};

export const setPinterestToken = (token: string, expiresIn: number): void => {
    localStorage.setItem(PINTEREST_TOKEN_KEY, token);
    localStorage.setItem(PINTEREST_TOKEN_EXPIRY_KEY, String(Date.now() + expiresIn * 1000));
};

export const clearPinterestToken = (): void => {
    localStorage.removeItem(PINTEREST_TOKEN_KEY);
    localStorage.removeItem(PINTEREST_TOKEN_EXPIRY_KEY);
};

export const isPinterestConnected = (): boolean => {
    return getPinterestToken() !== null;
};

export const startPinterestOAuth = (appId: string): Promise<{ access_token: string; expires_in: number }> => {
    return new Promise((resolve, reject) => {
          const redirectUri = `${window.location.origin}/api/pinterest/callback`;
          const scope = 'boards:read,pins:read';
          const state = Math.random().toString(36).substring(2, 15);
          const authUrl = `https://www.pinterest.com/oauth/?client_id=${appId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${scope}&state=${state}`;

          const popup = window.open(authUrl, 'pinterest_auth', 'width=600,height=700,scrollbars=yes');
          if (!popup) {
                  reject(new Error('Popup blocked. Please allow popups for this site.'));
                  return;
          }

          let isSettled = false;
          let popupClosedAt: number | null = null;

          const cleanup = () => {
                  clearInterval(checkClosed);
                  window.removeEventListener('message', handleMessage);
          };

          const settleResolve = (token: string, expiresIn?: number) => {
                  if (isSettled) return;
                  isSettled = true;
                  cleanup();
                  resolve({ access_token: token, expires_in: expiresIn || 2592000 });
          };

          const settleReject = (message: string) => {
                  if (isSettled) return;
                  isSettled = true;
                  cleanup();
                  reject(new Error(message));
          };

          const handleMessage = (event: MessageEvent) => {
                  if (event.origin !== window.location.origin) return;
                  try {
                            const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
                            if (data.success && data.access_token) {
                                      settleResolve(data.access_token, data.expires_in);
                            } else if (data.success === false) {
                                      settleReject(data.error || 'Pinterest authorization failed.');
                            }
                  } catch {}
          };

          window.addEventListener('message', handleMessage);

          // Fallback: if popup closes, allow a short grace period for the postMessage to arrive.
          const checkClosed = setInterval(() => {
                  if (isSettled) return;
                  if (!popup.closed) {
                            popupClosedAt = null;
                            return;
                  }

                  if (popupClosedAt === null) {
                            popupClosedAt = Date.now();
                            return;
                  }

                  if (Date.now() - popupClosedAt > 1200) {
                            settleReject('Pinterest authorization window was closed.');
                  }
          }, 250);
    });
};

// --- Boards API ---
export const fetchUserBoards = async (pageSize = 25, bookmark?: string): Promise<{ items: PinterestBoard[]; bookmark?: string }> => {
    const token = getPinterestToken();
    if (!token) throw new Error('Not connected to Pinterest. Please connect first.');

    let url = `${PINTEREST_BOARDS_ENDPOINT}?page_size=${pageSize}`;
    if (bookmark) url += `&bookmark=${encodeURIComponent(bookmark)}`;

    const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
          clearPinterestToken();
          throw new Error('Pinterest session expired. Please reconnect.');
    }

    if (!response.ok) {
          const errText = await response.text();
          throw new Error(`Failed to fetch boards (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const items: PinterestBoard[] = (data.items || []).map((b: any) => ({
          id: b.id,
          name: b.name || 'Untitled Board',
          description: b.description || '',
          pin_count: b.pin_count || 0,
          image_thumbnail_url: b.media?.image_cover_url || b.image_thumbnail_url || null,
          privacy: b.privacy || 'PUBLIC',
    }));

    return { items, bookmark: data.bookmark || undefined };
};

export const fetchBoardPins = async (boardId: string, pageSize = 25, bookmark?: string): Promise<{ items: PinterestBoardPin[]; bookmark?: string }> => {
    const token = getPinterestToken();
    if (!token) throw new Error('Not connected to Pinterest. Please connect first.');

    let url = `${PINTEREST_BOARDS_ENDPOINT}?board_id=${boardId}&page_size=${pageSize}`;
    if (bookmark) url += `&bookmark=${encodeURIComponent(bookmark)}`;

    const response = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
          clearPinterestToken();
          throw new Error('Pinterest session expired. Please reconnect.');
    }

    if (!response.ok) {
          const errText = await response.text();
          throw new Error(`Failed to fetch pins (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const items: PinterestBoardPin[] = (data.items || []).map((pin: any) => {
          const images = pin.media?.images || pin.images || {};
          const imageUrl = images.original?.url || images['564x']?.url || images['474x']?.url || images['236x']?.url || Object.values(images).find((v: any) => v?.url)?.url || '';
          return {
                  id: pin.id || `pin-${Math.random().toString(36).slice(2, 9)}`,
                  title: pin.title || 'Untitled Pin',
                  description: pin.description || pin.alt_text || '',
                  imageUrl,
                  link: pin.link,
          };
    }).filter((pin: PinterestBoardPin) => pin.imageUrl);

    return { items, bookmark: data.bookmark || undefined };
};

// --- Existing search (kept for backward compat) ---
export const translatePinterestError = (error: unknown): string => {
    if (error instanceof Error) {
          if (error.message.includes('400')) return 'Please enter a valid Pinterest search term.';
          if (error.message.includes('401') || error.message.includes('403')) return 'Pinterest authorization failed. Please reconnect.';
          if (error.message.includes('429')) return 'Pinterest rate limit reached. Please wait a moment.';
          if (error.message.includes('500') || error.message.includes('502') || error.message.includes('503')) return 'Pinterest is temporarily unavailable.';
          if (error.message.includes('NetworkError') || error.message.includes('Failed to fetch')) return 'Unable to reach Pinterest. Check your connection.';
          return error.message || 'Pinterest operation failed.';
    }
    return 'Pinterest operation failed.';
};

export const searchPinterestPins = async (query: string, pageSize = 12): Promise<PinterestPin[]> => {
    const trimmedQuery = query.trim();
    if (!trimmedQuery) return [];

    const response = await fetch(PINTEREST_SEARCH_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmedQuery, pageSize: clampPageSize(pageSize) }),
    });

    if (!response.ok) {
          const body = await response.text().catch(() => '');
          throw new Error(`Pinterest API error (${response.status}): ${body || response.statusText}`);
    }

    const payload: PinterestProxySuccess = await response.json().catch(() => ({ items: [] }));
    return Array.isArray(payload.items) ? payload.items : [];
};
