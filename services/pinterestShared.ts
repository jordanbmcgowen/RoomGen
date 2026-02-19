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

export interface PinterestProxyRequest {
  query?: string;
  pageSize?: number;
}

export interface PinterestProxySuccess {
  items: PinterestPin[];
}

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

export const mapPinterestPayload = (payload: PinterestSearchResponse): PinterestPin[] => {
  const rawItems = Array.isArray(payload.items)
    ? payload.items
    : Array.isArray(payload.data)
      ? payload.data
      : [];

  return rawItems
    .map((item, index) => mapPinterestItem(item, index))
    .filter((pin): pin is PinterestPin => Boolean(pin));
};

export const clampPageSize = (pageSize = 12): number => Math.max(1, Math.min(pageSize, 50));
