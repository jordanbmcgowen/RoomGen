const GOOGLE_PHOTOS_ALBUMS_ENDPOINT = '/api/google/albums';

// --- Types ---
export interface GoogleAlbum {
    id: string;
    title: string;
    mediaItemsCount: number;
    coverPhotoBaseUrl?: string;
}

export interface GooglePhoto {
    id: string;
    filename: string;
    baseUrl: string;
    mimeType: string;
}

// --- Token storage ---
const GOOGLE_TOKEN_KEY = 'google_photos_access_token';
const GOOGLE_TOKEN_EXPIRY_KEY = 'google_photos_token_expiry';

export const getGooglePhotosToken = (): string | null => {
    const token = localStorage.getItem(GOOGLE_TOKEN_KEY);
    const expiry = localStorage.getItem(GOOGLE_TOKEN_EXPIRY_KEY);
    if (!token || !expiry) return null;
    if (Date.now() > parseInt(expiry, 10)) {
        localStorage.removeItem(GOOGLE_TOKEN_KEY);
        localStorage.removeItem(GOOGLE_TOKEN_EXPIRY_KEY);
        return null;
    }
    return token;
};

export const setGooglePhotosToken = (token: string, expiresIn: number): void => {
    localStorage.setItem(GOOGLE_TOKEN_KEY, token);
    localStorage.setItem(GOOGLE_TOKEN_EXPIRY_KEY, String(Date.now() + expiresIn * 1000));
};

export const clearGooglePhotosToken = (): void => {
    localStorage.removeItem(GOOGLE_TOKEN_KEY);
    localStorage.removeItem(GOOGLE_TOKEN_EXPIRY_KEY);
};

export const isGooglePhotosConnected = (): boolean => {
    return getGooglePhotosToken() !== null;
};

// --- OAuth flow ---
export const startGooglePhotosOAuth = (clientId: string): Promise<{ access_token: string; expires_in: number }> => {
    return new Promise((resolve, reject) => {
        const redirectUri = `${window.location.origin}/api/google/callback`;
        const scope = 'https://www.googleapis.com/auth/photoslibrary.readonly';
        const state = Math.random().toString(36).substring(2, 15);
        const authUrl =
            `https://accounts.google.com/o/oauth2/v2/auth` +
            `?client_id=${encodeURIComponent(clientId)}` +
            `&redirect_uri=${encodeURIComponent(redirectUri)}` +
            `&response_type=code` +
            `&scope=${encodeURIComponent(scope)}` +
            `&state=${state}` +
            `&access_type=online` +
            `&prompt=consent`;

        const popup = window.open(authUrl, 'google_photos_auth', 'width=600,height=700,scrollbars=yes');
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
            resolve({ access_token: token, expires_in: expiresIn || 3600 });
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
                    const grantedScope: string = data.scope || '';
                    if (!grantedScope.includes('photoslibrary')) {
                        settleReject(
                            'Google Photos access was not granted. ' +
                            'Please ensure "photoslibrary.readonly" is added to your OAuth consent screen ' +
                            `scopes in Google Cloud Console. Granted scope: "${grantedScope || '(none)'}"`
                        );
                        return;
                    }
                    settleResolve(data.access_token, data.expires_in);
                } else if (data.success === false) {
                    settleReject(data.error || 'Google Photos authorization failed.');
                }
            } catch {}
        };

        window.addEventListener('message', handleMessage);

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
                settleReject('Google Photos authorization window was closed.');
            }
        }, 250);
    });
};

// --- Albums API ---
export const fetchGoogleAlbums = async (pageSize = 50, pageToken?: string): Promise<{ items: GoogleAlbum[]; nextPageToken?: string }> => {
    const token = getGooglePhotosToken();
    if (!token) throw new Error('Not connected to Google Photos. Please connect first.');

    let url = `${GOOGLE_PHOTOS_ALBUMS_ENDPOINT}?page_size=${pageSize}`;
    if (pageToken) url += `&page_token=${encodeURIComponent(pageToken)}`;

    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
        clearGooglePhotosToken();
        throw new Error('Google Photos session expired. Please reconnect.');
    }

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Failed to fetch albums (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const items: GoogleAlbum[] = (data.albums || []).map((a: any) => ({
        id: a.id,
        title: a.title || 'Untitled Album',
        mediaItemsCount: parseInt(a.mediaItemsCount || '0', 10),
        coverPhotoBaseUrl: a.coverPhotoBaseUrl || undefined,
    }));

    return { items, nextPageToken: data.nextPageToken || undefined };
};

export const fetchRecentPhotos = async (pageSize = 50, pageToken?: string): Promise<{ items: GooglePhoto[]; nextPageToken?: string }> => {
    const token = getGooglePhotosToken();
    if (!token) throw new Error('Not connected to Google Photos. Please connect first.');

    let url = `${GOOGLE_PHOTOS_ALBUMS_ENDPOINT}?all=true&page_size=${pageSize}`;
    if (pageToken) url += `&page_token=${encodeURIComponent(pageToken)}`;

    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
        clearGooglePhotosToken();
        throw new Error('Google Photos session expired. Please reconnect.');
    }

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Failed to fetch photos (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const items: GooglePhoto[] = (data.mediaItems || [])
        .filter((item: any) => item.mimeType?.startsWith('image/'))
        .map((item: any) => ({
            id: item.id,
            filename: item.filename || 'photo',
            baseUrl: item.baseUrl,
            mimeType: item.mimeType,
        }));

    return { items, nextPageToken: data.nextPageToken || undefined };
};

export const fetchAlbumPhotos = async (albumId: string, pageSize = 50, pageToken?: string): Promise<{ items: GooglePhoto[]; nextPageToken?: string }> => {
    const token = getGooglePhotosToken();
    if (!token) throw new Error('Not connected to Google Photos. Please connect first.');

    let url = `${GOOGLE_PHOTOS_ALBUMS_ENDPOINT}?album_id=${encodeURIComponent(albumId)}&page_size=${pageSize}`;
    if (pageToken) url += `&page_token=${encodeURIComponent(pageToken)}`;

    const response = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
    });

    if (response.status === 401) {
        clearGooglePhotosToken();
        throw new Error('Google Photos session expired. Please reconnect.');
    }

    if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Failed to fetch photos (${response.status}): ${errText}`);
    }

    const data = await response.json();
    const items: GooglePhoto[] = (data.mediaItems || [])
        .filter((item: any) => item.mimeType?.startsWith('image/'))
        .map((item: any) => ({
            id: item.id,
            filename: item.filename || 'photo',
            baseUrl: item.baseUrl,
            mimeType: item.mimeType,
        }));

    return { items, nextPageToken: data.nextPageToken || undefined };
};
