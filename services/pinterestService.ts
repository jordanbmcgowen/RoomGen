export interface PinterestImageVariant {
  url?: string;
  width?: number;
  height?: number;
}

export interface PinterestMedia {
  images?: {
    [key: string]: PinterestImageVariant | undefined;
    original?: PinterestImageVariant;
    '564x'?: PinterestImageVariant;
    '474x'?: PinterestImageVariant;
    '236x'?: PinterestImageVariant;
  };
}

export interface PinterestSearchItem {
  id?: string;
  title?: string;
  description?: string;
  alt_text?: string;
  dominant_color?: string;
  link?: string;
  media?: PinterestMedia;
  images?: PinterestMedia['images'];
}

export interface PinterestSearchResponse {
  items?: PinterestSearchItem[];
  data?: PinterestSearchItem[];
}

export interface PinterestPin {
  id: string;
  imageUrl: string;
  title: string;
  description: string;
  link?: string;
  dominantColor?: string;
}

const PINTEREST_API_BASE_URL = import.meta.env.VITE_PINTEREST_API_BASE_URL || 'https://api.pinterest.com/v5';
const PINTEREST_ACCESS_TOKEN = import.meta.env.VITE_PINTEREST_ACCESS_TOKEN;

const getImageUrlFromItem = (item: PinterestSearchItem): string | null => {
  const images = item.media?.images || item.images;
  if (!images) return null;

  return (
    images.original?.url ||
    images['564x']?.url ||
    images['474x']?.url ||
    images['236x']?.url ||
    Object.values(images).find((variant) => variant?.url)?.url ||
    null
  );
};

const mapPinterestItem = (item: PinterestSearchItem, index: number): PinterestPin | null => {
  if (!item || typeof item !== 'object') return null;

  const imageUrl = getImageUrlFromItem(item);
  if (!imageUrl) return null;

  return {
    id: item.id || `pin-${index}-${Math.random().toString(36).slice(2, 9)}`,
    imageUrl,
    title: item.title?.trim() || 'Pinterest Inspiration',
    description: item.description?.trim() || item.alt_text?.trim() || '',
    link: item.link,
    dominantColor: item.dominant_color,
  };
};

export const translatePinterestError = (error: unknown): string => {
  if (error instanceof Error) {
    if (error.message.includes('PINTEREST_TOKEN_MISSING')) {
      return 'Pinterest search is not configured yet. Please add a Pinterest API token.';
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

  if (!PINTEREST_ACCESS_TOKEN) {
    throw new Error('PINTEREST_TOKEN_MISSING');
  }

  const searchUrl = new URL(`${PINTEREST_API_BASE_URL}/pins/search`);
  searchUrl.searchParams.set('query', trimmedQuery);
  searchUrl.searchParams.set('page_size', `${Math.max(1, Math.min(pageSize, 50))}`);

  const response = await fetch(searchUrl.toString(), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${PINTEREST_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Pinterest API error (${response.status}): ${body || response.statusText}`);
  }

  const payload: PinterestSearchResponse = await response.json().catch(() => ({}));
  const rawItems = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.data)
      ? payload.data
      : [];

  return rawItems
    .map((item, index) => mapPinterestItem(item, index))
    .filter((pin): pin is PinterestPin => Boolean(pin));
};
