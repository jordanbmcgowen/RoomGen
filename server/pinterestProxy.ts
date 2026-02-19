import { clampPageSize, mapPinterestPayload, type PinterestProxyRequest, type PinterestProxySuccess, type PinterestSearchResponse } from '../services/pinterestShared';

const DEFAULT_PINTEREST_API_BASE_URL = 'https://api.pinterest.com/v5';

export interface PinterestProxyConfig {
  apiKey?: string;
  apiBaseUrl?: string;
}

export interface PinterestProxyResult {
  status: number;
  body: PinterestProxySuccess | { error: string };
}

export const parseAllowedOrigins = (raw?: string): string[] =>
  (raw || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);

export const resolveCorsOrigin = (origin: string | undefined, allowedOrigins: string[]): string => {
  if (allowedOrigins.length === 0) {
    return '*';
  }

  if (origin && allowedOrigins.includes(origin)) {
    return origin;
  }

  return allowedOrigins[0];
};

export const validatePinterestRequest = (input: PinterestProxyRequest): { query: string; pageSize: number } | null => {
  const query = input.query?.trim();
  if (!query || query.length < 2 || query.length > 100) {
    return null;
  }

  const pageSize = clampPageSize(typeof input.pageSize === 'number' ? input.pageSize : 12);
  return { query, pageSize };
};

export const handlePinterestSearch = async (
  input: PinterestProxyRequest,
  config: PinterestProxyConfig,
): Promise<PinterestProxyResult> => {
  const valid = validatePinterestRequest(input);
  if (!valid) {
    return { status: 400, body: { error: 'Invalid request. Provide query (2-100 chars).' } };
  }

  if (!config.apiKey) {
    return { status: 500, body: { error: 'PINTEREST_API_KEY is missing on the server.' } };
  }

  const pinterestUrl = new URL(`${config.apiBaseUrl || DEFAULT_PINTEREST_API_BASE_URL}/pins/search`);
  pinterestUrl.searchParams.set('query', valid.query);
  pinterestUrl.searchParams.set('page_size', `${valid.pageSize}`);

  const response = await fetch(pinterestUrl.toString(), {
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    return {
      status: response.status,
      body: { error: `Pinterest API error: ${body || response.statusText}` },
    };
  }

  const payload: PinterestSearchResponse = await response.json().catch(() => ({}));
  return {
    status: 200,
    body: { items: mapPinterestPayload(payload) },
  };
};
