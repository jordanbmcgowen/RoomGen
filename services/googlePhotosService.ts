const PICKER_ENDPOINT = '/api/google/albums';

// --- Types ---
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

export const isGooglePhotosConnected = (): boolean => getGooglePhotosToken() !== null;

// --- OAuth flow (Picker API scope) ---
export const startGooglePhotosOAuth = (
  clientId: string
): Promise<{ access_token: string; expires_in: number; scope: string }> => {
  return new Promise((resolve, reject) => {
    const redirectUri = `${window.location.origin}/api/google/callback`;
    const scope = 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly';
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

    const settleResolve = (token: string, expiresIn?: number, scope?: string) => {
      if (isSettled) return;
      isSettled = true;
      cleanup();
      resolve({ access_token: token, expires_in: expiresIn || 3600, scope: scope || '' });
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
          settleResolve(data.access_token, data.expires_in, data.scope);
        } else if (data.success === false) {
          settleReject(data.error || 'Google Photos authorization failed.');
        }
      } catch {}
    };

    window.addEventListener('message', handleMessage);

    const checkClosed = setInterval(() => {
      if (isSettled) return;
      if (!popup.closed) { popupClosedAt = null; return; }
      if (popupClosedAt === null) { popupClosedAt = Date.now(); return; }
      if (Date.now() - popupClosedAt > 1200) {
        settleReject('Google Photos authorization window was closed.');
      }
    }, 250);
  });
};

// --- Picker API: Step 1 - Create session ---
export const createPickerSession = async (): Promise<{ id: string; pickerUri: string }> => {
  const token = getGooglePhotosToken();
  if (!token) throw new Error('Not connected to Google Photos. Please connect first.');

  const response = await fetch(PICKER_ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (response.status === 401) {
    clearGooglePhotosToken();
    throw new Error('Google Photos session expired. Please reconnect.');
  }
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to create picker session (${response.status}): ${errText}`);
  }

  return response.json();
};

// --- Picker API: Step 2 - Poll session until user finishes selecting ---
export const pollPickerSession = async (
  sessionId: string,
  onProgress?: (status: string) => void
): Promise<void> => {
  const token = getGooglePhotosToken();
  if (!token) throw new Error('Not connected to Google Photos. Please connect first.');

  const MAX_WAIT_MS = 5 * 60 * 1000;
  const start = Date.now();

  while (Date.now() - start < MAX_WAIT_MS) {
    const response = await fetch(
      `${PICKER_ENDPOINT}?session_id=${encodeURIComponent(sessionId)}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Failed to poll session (${response.status}): ${errText}`);
    }

    const data = await response.json();
    if (data.mediaItemsSet) return;

    onProgress?.('Waiting for photo selection in Google Photos...');
    const waitMs =
      data.pollingConfig?.pollInterval
        ? parseFloat(data.pollingConfig.pollInterval) * 1000
        : 2000;
    await new Promise((r) => setTimeout(r, waitMs));
  }

  throw new Error('Timed out waiting for photo selection. Please try again.');
};

// --- Picker API: Step 3 - List selected media items ---
export const listPickerItems = async (sessionId: string): Promise<GooglePhoto[]> => {
  const token = getGooglePhotosToken();
  if (!token) throw new Error('Not connected to Google Photos. Please connect first.');

  const response = await fetch(
    `${PICKER_ENDPOINT}?session_id=${encodeURIComponent(sessionId)}&list=true`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (response.status === 401) {
    clearGooglePhotosToken();
    throw new Error('Google Photos session expired. Please reconnect.');
  }
  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to list picker items (${response.status}): ${errText}`);
  }

  const data = await response.json();
  return (data.mediaItems || [])
    .filter((item: any) => item.mediaFile?.mimeType?.startsWith('image/'))
    .map((item: any) => ({
      id: item.id,
      filename: item.mediaFile?.filename || 'photo',
      baseUrl: item.mediaFile?.baseUrl || '',
      mimeType: item.mediaFile?.mimeType || 'image/jpeg',
    }));
};

// --- Convenience: run the full picker flow and return selected photos ---
export const runPickerFlow = async (
  onStatus?: (msg: string) => void
): Promise<GooglePhoto[]> => {
  onStatus?.('Opening Google Photos picker...');
  const session = await createPickerSession();

  const pickerWindow = window.open(
    session.pickerUri + '/autoclose',
    '_blank',
    'width=1000,height=700'
  );
  if (!pickerWindow) throw new Error('Popup blocked. Please allow popups for this site.');

  onStatus?.('Select your photos in the Google Photos window, then return here.');
  await pollPickerSession(session.id, onStatus);

  onStatus?.('Loading your selected photos...');
  const photos = await listPickerItems(session.id);

  const token = getGooglePhotosToken();
  if (token) {
    fetch(`${PICKER_ENDPOINT}?session_id=${encodeURIComponent(session.id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => {});
  }

  return photos;
};
