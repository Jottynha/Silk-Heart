const GOOGLE_BOOKS_API = 'https://www.googleapis.com/books/v1/volumes';
const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_IMAGE_BASE = 'https://image.tmdb.org/t/p/w500';
const RAWG_API = 'https://api.rawg.io/api/games';
const ANILIST_API = 'https://graphql.anilist.co';

function firstText(...values) {
  return values.find((value) => typeof value === 'string' && value.trim())?.trim() || '';
}

function describeApiError(payload, response) {
  const apiError = payload?.error;
  const nestedErrors = Array.isArray(apiError?.errors)
    ? apiError.errors
    : Array.isArray(payload?.errors)
      ? payload.errors
      : [];
  const nestedMessages = nestedErrors
    .map((item) => firstText(item?.message, item?.reason, item?.domain))
    .filter(Boolean);

  const message = firstText(
    typeof apiError === 'string' ? apiError : '',
    apiError?.message,
    payload?.status_message,
    payload?.detail,
    payload?.message,
    ...nestedMessages,
  );

  const status = `HTTP ${response.status}${response.statusText ? ` ${response.statusText}` : ''}`;
  return message ? `${message} (${status})` : `A fonte respondeu com ${status}.`;
}

function readableError(error, fallback = 'A fonte não respondeu.') {
  if (typeof error === 'string' && error.trim()) return error.trim();
  if (error instanceof Error && typeof error.message === 'string' && error.message.trim()) {
    return error.message.trim();
  }
  if (error && typeof error === 'object') {
    const message = firstText(error.message, error.error?.message, error.detail);
    if (message) return message;
    try {
      return JSON.stringify(error);
    } catch {
      return fallback;
    }
  }
  return fallback;
}

async function fetchJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new Error(`Falha de conexão: ${readableError(error, 'verifique sua conexão.')}`);
  }

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(describeApiError(payload, response));
  }
  if (Array.isArray(payload?.errors) && payload.errors.length) {
    const messages = payload.errors
      .map((item) => firstText(item?.message, item?.extensions?.message))
      .filter(Boolean);
    throw new Error(messages.join(' ') || 'A API retornou um erro GraphQL.');
  }
  return payload;
}

function secureImageUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol === 'http:') url.protocol = 'https:';
    if (url.protocol !== 'https:') return '';
    return url.href;
  } catch {
    return '';
  }
}

function getYear(value) {
  const match = String(value || '').match(/\b(\d{4})\b/);
  return match ? match[1] : '';
}

function normaliseBook(item) {
  const info = item.volumeInfo || {};
  const image = info.imageLinks?.extraLarge
    || info.imageLinks?.large
    || info.imageLinks?.medium
    || info.imageLinks?.thumbnail
    || info.imageLinks?.smallThumbnail;
  const coverUrl = secureImageUrl(image);
  if (!coverUrl) return null;
  return {
    id: `google-books-${item.id}`,
    provider: 'Google Books',
    providerKey: 'google-books',
    title: [info.title, info.subtitle].filter(Boolean).join(': '),
    creator: Array.isArray(info.authors) ? info.authors.join(', ') : '',
    year: getYear(info.publishedDate),
    coverUrl,
    externalId: item.id,
    externalUrl: info.infoLink || info.canonicalVolumeLink || `https://books.google.com/books?id=${encodeURIComponent(item.id)}`,
  };
}

function normalizeSearchText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function bookTitleScore(title, query) {
  const normalizedTitle = normalizeSearchText(title);
  const normalizedQuery = normalizeSearchText(query);
  if (!normalizedTitle || !normalizedQuery) return 0;
  if (normalizedTitle === normalizedQuery) return 4;
  if (normalizedTitle.startsWith(normalizedQuery)) return 3;
  if (normalizedTitle.includes(normalizedQuery)) return 2;
  return 1;
}

async function searchGoogleBooks(query) {
  // Usa a busca textual geral em vez de intitle:. Há relatos recentes de
  // regressão na API para consultas com operadores de campo, incluindo intitle.
  const params = new URLSearchParams({
    q: query,
    maxResults: '10',
    printType: 'books',
    orderBy: 'relevance',
  });
  const data = await fetchJson(`${GOOGLE_BOOKS_API}?${params}`);
  return (data.items || [])
    .map(normaliseBook)
    .filter(Boolean)
    .sort((a, b) => bookTitleScore(b.title, query) - bookTitleScore(a.title, query));
}

function normaliseTmdb(item, type) {
  const poster = item.poster_path;
  if (!poster) return null;
  const title = type === 'movie' ? item.title : item.name;
  const date = type === 'movie' ? item.release_date : item.first_air_date;
  return {
    id: `tmdb-${type}-${item.id}`,
    provider: 'TMDB',
    providerKey: 'tmdb',
    title: title || item.original_title || item.original_name || 'Sem título',
    creator: item.original_title && item.original_title !== title ? `Título original: ${item.original_title}` : '',
    year: getYear(date),
    coverUrl: `${TMDB_IMAGE_BASE}${poster}`,
    externalId: String(item.id),
    externalUrl: `https://www.themoviedb.org/${type}/${item.id}`,
  };
}

async function searchTmdb(query, category, token) {
  if (!token) {
    throw new Error('Adicione seu Read Access Token do TMDB em “Configurar fontes”.');
  }
  const type = category === 'serie' ? 'tv' : 'movie';
  const params = new URLSearchParams({ query, include_adult: 'false', language: 'pt-BR', page: '1' });
  const data = await fetchJson(`${TMDB_API}/search/${type}?${params}`, {
    headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
  });
  return (data.results || []).map((item) => normaliseTmdb(item, type)).filter(Boolean);
}

function normaliseRawg(item) {
  const coverUrl = secureImageUrl(item.background_image);
  if (!coverUrl) return null;
  return {
    id: `rawg-${item.id}`,
    provider: 'RAWG',
    providerKey: 'rawg',
    title: item.name || 'Sem título',
    creator: Array.isArray(item.developers) ? item.developers.map((developer) => developer.name).join(', ') : '',
    year: getYear(item.released),
    coverUrl,
    externalId: String(item.id),
    externalUrl: item.slug ? `https://rawg.io/games/${item.slug}` : `https://rawg.io/`,
  };
}

async function searchRawg(query, apiKey) {
  if (!apiKey) {
    throw new Error('Adicione sua chave da RAWG em “Configurar fontes”.');
  }
  const params = new URLSearchParams({ key: apiKey, search: query, page_size: '10' });
  const data = await fetchJson(`${RAWG_API}?${params}`);
  return (data.results || []).map(normaliseRawg).filter(Boolean);
}

async function searchAniListType(query, type) {
  const graphQuery = `
    query ($search: String) {
      Page(page: 1, perPage: 10) {
        media(search: $search, type: ${type}, isAdult: false, sort: SEARCH_MATCH) {
          id
          title { romaji english native }
          coverImage { extraLarge large }
          startDate { year }
          siteUrl
        }
      }
    }
  `;
  const data = await fetchJson(ANILIST_API, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: graphQuery, variables: { search: query } }),
  });

  return (data?.data?.Page?.media || []).map((item) => {
    const coverUrl = secureImageUrl(item.coverImage?.extraLarge || item.coverImage?.large);
    if (!coverUrl) return null;
    return {
      id: `anilist-${type}-${item.id}`,
      provider: 'AniList',
      providerKey: 'anilist',
      title: item.title?.english || item.title?.romaji || item.title?.native || 'Sem título',
      creator: type === 'MANGA' ? 'Mangá' : 'Anime',
      year: item.startDate?.year ? String(item.startDate.year) : '',
      coverUrl,
      externalId: String(item.id),
      externalUrl: item.siteUrl || `https://anilist.co/${type.toLowerCase()}/${item.id}`,
    };
  }).filter(Boolean);
}

async function searchAniList(query) {
  const responses = await Promise.allSettled([
    searchAniListType(query, 'ANIME'),
    searchAniListType(query, 'MANGA'),
  ]);
  const results = [];
  const errors = [];
  responses.forEach((response) => {
    if (response.status === 'fulfilled') results.push(...response.value);
    else errors.push(response.reason?.message || 'Erro ao consultar AniList.');
  });
  if (!results.length && errors.length) throw new Error(errors.join(' '));
  return results;
}

/**
 * Search for cover/poster candidates by the selected work category.
 * API credentials are supplied by the caller and are never embedded in the bundle.
 */
export async function searchArtwork({ query, category, credentials = {} }) {
  const cleanQuery = String(query || '').trim();
  if (cleanQuery.length < 2) throw new Error('Digite pelo menos dois caracteres para pesquisar.');

  let providers = [];
  switch (category) {
    case 'livro':
      providers = [{ name: 'Google Books', search: () => searchGoogleBooks(cleanQuery) }];
      break;
    case 'filme':
    case 'serie':
      providers = [{ name: 'TMDB', search: () => searchTmdb(cleanQuery, category, credentials.tmdbToken) }];
      break;
    case 'jogo':
      providers = [{ name: 'RAWG', search: () => searchRawg(cleanQuery, credentials.rawgKey) }];
      break;
    case 'anime-manga':
      providers = [{ name: 'AniList', search: () => searchAniList(cleanQuery) }];
      break;
    case 'quadrinho':
      providers = [
        { name: 'Google Books', search: () => searchGoogleBooks(cleanQuery) },
        { name: 'AniList', search: () => searchAniList(cleanQuery) },
      ];
      break;
    case 'musica':
      throw new Error('A busca automática de capas de música ainda não foi integrada. Você pode informar uma URL de imagem manualmente.');
    case 'outro':
    default:
      throw new Error('Escolha uma categoria compatível com as fontes automáticas ou informe uma URL de imagem manualmente.');
  }

  const responses = await Promise.allSettled(providers.map((provider) => provider.search()));
  const results = [];
  const warnings = [];
  responses.forEach((response, index) => {
    if (response.status === 'fulfilled') results.push(...response.value);
    else warnings.push(`${providers[index].name}: ${readableError(response.reason)}`);
  });

  const unique = new Map();
  results.forEach((item) => {
    if (!unique.has(item.id)) unique.set(item.id, item);
  });

  return { results: [...unique.values()].slice(0, 20), warnings };
}

export function loadApiSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem('estante-api-settings-v1') || '{}');
    return {
      tmdbToken: String(settings.tmdbToken || ''),
      rawgKey: String(settings.rawgKey || ''),
    };
  } catch {
    return { tmdbToken: '', rawgKey: '' };
  }
}

export function saveApiSettings(settings) {
  const clean = {
    tmdbToken: String(settings.tmdbToken || '').trim(),
    rawgKey: String(settings.rawgKey || '').trim(),
  };
  localStorage.setItem('estante-api-settings-v1', JSON.stringify(clean));
  return clean;
}

export function clearApiSettings() {
  localStorage.removeItem('estante-api-settings-v1');
}
