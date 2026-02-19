import { clampPageSize, type PinterestPin, type PinterestProxySuccess } from './pinterestShared';

const PINTEREST_SEARCH_ENDPOINT = '/api/pinterest/search';

export type { PinterestPin };

export const translatePinterestError = (error: unknown): string => {
  if (error instanceof Error) {
    if (error.message.includes('400')) {
      return 'Please enter a valid Pinterest search term.';
    }

    if (error.message.includes('401') || error.message.includes('403')) {
      return 'Pinterest authorization failed. Please reconnect or update API credentials.';
    }

    if (error.message.includes('429')) {
      return 'Pinterest rate limit reached. Please wait a moment and try again.';
    }

    if (error.message.includes('500') || error.message.includes('502') || error.message.includes('503')) {
      return 'Pinterest is temporarily unavailable. Please try again soon.';
    }

    if (error.message.includes('NetworkError') || error.message.includes('Failed to fetch')) {
      return 'Unable to reach Pinterest. Check your internet connection and try again.';
    }

    return error.message || 'Pinterest search failed. Please try again.';
  }

  return 'Pinterest search failed. Please try again.';
};

export const searchPinterestPins = async (query: string, pageSize = 12): Promise<PinterestPin[]> => {
  const trimmedQuery = query.trim();
  if (!trimmedQuery) return [];

  const response = await fetch(PINTEREST_SEARCH_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      query: trimmedQuery,
      pageSize: clampPageSize(pageSize),
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Pinterest API error (${response.status}): ${body || response.statusText}`);
  }

  const payload: PinterestProxySuccess = await response.json().catch(() => ({ items: [] }));

  return Array.isArray(payload.items) ? payload.items : [];
};
