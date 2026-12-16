const DATA_URL = `${import.meta.env?.BASE_URL || '/'}data/obras.json`;

export const CATEGORIES = [
  { value: 'livro', label: 'Livros' },
  { value: 'filme', label: 'Filmes' },
  { value: 'serie', label: 'Séries' },
  { value: 'jogo', label: 'Jogos' },
  { value: 'anime-manga', label: 'Anime / Mangá' },
  { value: 'quadrinho', label: 'Quadrinhos' },
  { value: 'musica', label: 'Música' },
  { value: 'outro', label: 'Outros' },
];

export async function loadCatalog() {
  const response = await fetch(DATA_URL, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Não foi possível carregar ${DATA_URL} (${response.status}).`);
  }

  const catalog = await response.json();
  if (!catalog || !Array.isArray(catalog.works)) {
    throw new Error('O arquivo obras.json não possui uma lista "works" válida.');
  }

  return {
    schemaVersion: Number(catalog.schemaVersion) || 1,
    updatedAt: catalog.updatedAt || null,
    importedFrom: catalog.importedFrom || null,
    works: catalog.works.map(normalizeWork),
  };
}

export function normalizeWork(work) {
  if (!work || typeof work !== 'object') {
    throw new Error('Foi encontrado um registro inválido no catálogo.');
  }

  const title = String(work.title || '').trim();
  if (!title) throw new Error('Toda obra precisa ter um título.');

  const rating = work.rating === null || work.rating === undefined || work.rating === ''
    ? null
    : Number(work.rating);
  if (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 5 || rating * 2 % 1 !== 0)) {
    throw new Error(`A nota de "${title}" deve estar entre 0 e 5, em intervalos de 0,5.`);
  }

  return {
    id: String(work.id || createId()),
    title,
    category: CATEGORIES.some((item) => item.value === work.category) ? work.category : 'outro',
    rating,
    completedAt: normalizeDate(work.completedAt),
    sourceDateText: String(work.sourceDateText || ''),
    coverUrl: safeUrl(work.coverUrl),
    notes: String(work.notes || ''),
    creator: String(work.creator || ''),
    year: work.year ? String(work.year) : '',
    source: work.source && typeof work.source === 'object' ? work.source : null,
    imageSource: work.imageSource && typeof work.imageSource === 'object' ? work.imageSource : null,
    needsCategoryReview: Boolean(work.needsCategoryReview),
  };
}

export function createId() {
  return globalThis.crypto?.randomUUID?.() || `obra-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function safeUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(String(value));
    return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch {
    return '';
  }
}

function normalizeDate(value) {
  if (!value) return '';
  const date = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? '' : date;
}

export function makeExport(catalog) {
  return {
    schemaVersion: 2,
    updatedAt: new Date().toISOString().slice(0, 10),
    importedFrom: catalog.importedFrom || null,
    works: catalog.works.map((work) => ({ ...work })),
  };
}

export function downloadCatalog(catalog) {
  const exportData = makeExport(catalog);
  const content = JSON.stringify(exportData, null, 2);
  const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'obras.json';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  return exportData;
}

export async function parseCatalogFile(file) {
  const raw = JSON.parse(await file.text());
  if (!raw || !Array.isArray(raw.works)) {
    throw new Error('JSON inválido: esperava um objeto com uma lista "works".');
  }

  const works = raw.works.map(normalizeWork);
  const ids = new Set();
  for (const work of works) {
    if (ids.has(work.id)) throw new Error(`ID duplicado no arquivo: ${work.id}`);
    ids.add(work.id);
  }
  return {
    schemaVersion: 2,
    updatedAt: raw.updatedAt || null,
    importedFrom: raw.importedFrom || null,
    works,
  };
}
