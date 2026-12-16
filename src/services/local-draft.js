import { normalizeWork } from './catalog.js';

const DRAFT_KEY = 'estante-catalog-draft-v1';

/**
 * Produces a stable fingerprint for the normalized catalog. It is used only to
 * detect whether a local draft was created from the currently published JSON.
 */
export function fingerprintCatalog(catalog) {
  const normalized = {
    schemaVersion: Number(catalog?.schemaVersion) || 2,
    // Ignore updatedAt: a deploy can change the date without changing catalog content.
    importedFrom: catalog?.importedFrom || null,
    works: Array.isArray(catalog?.works) ? catalog.works.map(normalizeWork) : [],
  };
  const input = JSON.stringify(normalized);
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}-${input.length}`;
}

export function loadLocalDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const draft = JSON.parse(raw);
    if (!draft || draft.version !== 1 || !Array.isArray(draft.catalog?.works)) return null;
    return draft;
  } catch {
    return null;
  }
}

export function saveLocalDraft(catalog, baseFingerprint) {
  const draft = {
    version: 1,
    baseFingerprint,
    savedAt: new Date().toISOString(),
    exportedFingerprint: null,
    catalog: {
      schemaVersion: 2,
      updatedAt: catalog.updatedAt || null,
      importedFrom: catalog.importedFrom || null,
      works: catalog.works.map((work) => ({ ...work })),
    },
  };

  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return draft;
  } catch (error) {
    const detail = error?.name === 'QuotaExceededError'
      ? 'O navegador ficou sem espaço para salvar o rascunho.'
      : 'O navegador bloqueou o armazenamento local.';
    throw new Error(`${detail} Exporte o JSON para não perder as alterações.`);
  }
}

export function markLocalDraftExported(exportData) {
  const draft = loadLocalDraft();
  if (!draft) return;
  draft.exportedFingerprint = fingerprintCatalog(exportData);
  draft.exportedAt = new Date().toISOString();
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // The downloaded JSON already exists; this marker only helps detect a later deploy.
  }
}

export function clearLocalDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

export function normalizeDraftCatalog(draft) {
  if (!draft || !Array.isArray(draft.works)) {
    throw new Error('O rascunho local está inválido. Importe um JSON de backup.');
  }
  return {
    schemaVersion: Number(draft.schemaVersion) || 2,
    updatedAt: draft.updatedAt || null,
    importedFrom: draft.importedFrom || null,
    works: draft.works.map(normalizeWork),
  };
}
