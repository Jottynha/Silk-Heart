import './style.css';
import {
  CATEGORIES,
  createId,
  downloadCatalog,
  loadCatalog,
  normalizeWork,
  parseCatalogFile,
} from './services/catalog.js';
import {
  clearLocalDraft,
  fingerprintCatalog,
  loadLocalDraft,
  markLocalDraftExported,
  normalizeDraftCatalog,
  saveLocalDraft,
} from './services/local-draft.js';
import {
  clearApiSettings,
  loadApiSettings,
  saveApiSettings,
  searchArtwork,
} from './services/image-search.js';

const app = document.querySelector('#app');
const state = {
  catalog: { schemaVersion: 2, updatedAt: null, importedFrom: null, works: [] },
  search: '',
  category: 'todos',
  sort: 'recentes',
  reviewOnly: false,
  editingId: null,
  apiKeys: { tmdbToken: '', rawgKey: '' },
  coverResults: [],
  selectedImageSource: null,
  categoryChanged: false,
  publishedCatalog: null,
  publishedFingerprint: null,
  persistence: { status: 'none', savedAt: null, conflictingDraft: null, error: null },
};

const categoryLabel = (value) => CATEGORIES.find((item) => item.value === value)?.label || 'Outros';
const dateLabel = (value) => value
  ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
  : 'Sem data';
const ratingLabel = (value) => value === null || value === undefined ? 'Sem nota' : Number(value).toFixed(1).replace('.', ',');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function render() {
  const works = getVisibleWorks();
  const rated = state.catalog.works.filter((work) => work.rating !== null);
  const needsReview = state.catalog.works.filter((work) => work.needsCategoryReview).length;
  const average = rated.length
    ? (rated.reduce((sum, work) => sum + work.rating, 0) / rated.length).toFixed(1).replace('.', ',')
    : '—';

  app.innerHTML = `
    <div class="layout-shell">
      <aside class="sidebar">
        <a class="brand" href="#inicio" aria-label="Estante, início">
          <span class="brand-mark">e.</span>
          <span class="brand-copy"><strong>estante</strong><small>ACERVO PESSOAL</small></span>
        </a>
        <div class="sidebar-rule"></div>
        <p class="sidebar-label">ESPAÇO PESSOAL</p>
        <nav class="side-nav" aria-label="Navegação principal">
          <button class="nav-item active" type="button" data-nav="inicio"><span class="nav-icon">⌂</span> Visão geral</button>
          <button class="nav-item" type="button" data-nav="colecao"><span class="nav-icon">▤</span> Minha coleção <span class="nav-count">${state.catalog.works.length}</span></button>
        </nav>
        <p class="sidebar-label category-heading">CATEGORIAS</p>
        <nav class="side-nav category-nav" aria-label="Categorias">
          ${CATEGORIES.map((category) => `
            <button class="nav-item ${state.category === category.value && !state.reviewOnly ? 'active' : ''}" type="button" data-category="${category.value}">
              <span class="category-dot dot-${category.value}"></span>${escapeHtml(category.label)}
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-bottom">
          <div class="private-note"><span class="lock-mark">◇</span><div><strong>Seu acervo</strong><small>Rascunho salvo no navegador</small></div></div>
          <small class="sidebar-version">ESTANTE · VERSÃO 1.2</small>
        </div>
      </aside>

      <main class="main-content">
        <header class="topbar">
          <div class="breadcrumb"><span>ACERVO PESSOAL</span><span class="breadcrumb-separator">/</span><strong>VISÃO GERAL</strong></div>
          <div class="top-actions">
            <button class="button button-quiet" id="api-settings-button" type="button"><span>⚙</span> Fontes de imagem</button>
            <button class="button button-quiet" id="import-button" type="button"><span>↑</span> Importar JSON</button>
            <button class="button button-quiet" id="export-button" type="button"><span>↓</span> Exportar JSON</button>
            <button class="button button-primary" id="add-button" type="button"><span>＋</span> Adicionar obra</button>
          </div>
          <input id="import-file" type="file" accept="application/json,.json" hidden />
        </header>

        <section class="page-intro">
          <div>
            <p class="eyebrow">UM REGISTRO DO QUE PERMANECE</p>
            <h1>Seu universo,<br /><em>em um só lugar.</em></h1>
            <p class="intro-copy">Livros, filmes, jogos e outras obras que fizeram parte do seu caminho.</p>
          </div>
          <div class="intro-decoration" aria-hidden="true"><span class="decoration-line"></span><span class="decoration-orbit orbit-one"></span><span class="decoration-orbit orbit-two"></span><span class="decoration-star">✳</span></div>
        </section>

        ${renderPersistenceNotice()}

        ${needsReview ? `
          <section class="import-notice" aria-label="Categorias pendentes de revisão">
            <div><strong>${needsReview} ${needsReview === 1 ? 'obra precisa' : 'obras precisam'} de revisão de categoria.</strong><span>O PDF não informava o tipo de mídia; estes registros foram mantidos em “Outros” para evitar classificações inventadas.</span></div>
            <button class="button button-quiet" id="review-categories-button" type="button">Revisar agora ↗</button>
          </section>
        ` : ''}

        <section class="stats-grid" aria-label="Resumo do acervo">
          <article class="stat-card"><span class="stat-label">OBRAS NO ACERVO</span><strong>${state.catalog.works.length.toLocaleString('pt-BR')}</strong><span class="stat-foot">registros pessoais</span></article>
          <article class="stat-card"><span class="stat-label">AVALIADAS</span><strong>${rated.length.toLocaleString('pt-BR')}</strong><span class="stat-foot">com nota atribuída</span></article>
          <article class="stat-card"><span class="stat-label">NOTA MÉDIA</span><strong>${average}<small>${average === '—' ? '' : '/ 5'}</small></strong><span class="stat-foot">entre suas avaliações</span></article>
          <article class="stat-card stat-card-accent"><span class="stat-label">NOTA MÁXIMA</span><strong>${state.catalog.works.filter((work) => work.rating === 5).length.toLocaleString('pt-BR')}</strong><span class="stat-foot">obras com 5 estrelas</span></article>
        </section>

        <section class="collection-section" id="colecao">
          <div class="section-heading">
            <div><p class="eyebrow">CATÁLOGO</p><h2>Minha coleção <span class="heading-count">${state.catalog.works.length}</span></h2></div>
            <div class="collection-tools">
              <label class="search-box"><span>⌕</span><input id="search-input" type="search" placeholder="Buscar uma obra..." value="${escapeHtml(state.search)}" aria-label="Buscar uma obra" /><kbd> / </kbd></label>
              <label class="sort-select"><span class="sr-only">Ordenação</span><select id="sort-select"><option value="recentes" ${state.sort === 'recentes' ? 'selected' : ''}>Mais recentes</option><option value="nota" ${state.sort === 'nota' ? 'selected' : ''}>Maior nota</option><option value="titulo" ${state.sort === 'titulo' ? 'selected' : ''}>Título A–Z</option></select></label>
            </div>
          </div>
          <div class="filter-row">
            <button class="filter-chip ${state.category === 'todos' && !state.reviewOnly ? 'selected' : ''}" data-category="todos" type="button">Todas</button>
            ${CATEGORIES.map((category) => `<button class="filter-chip ${state.category === category.value && !state.reviewOnly ? 'selected' : ''}" data-category="${category.value}" type="button">${escapeHtml(category.label)}</button>`).join('')}
            ${state.reviewOnly ? '<button class="filter-chip selected" data-review-filter type="button">Somente pendentes ×</button>' : ''}
          </div>
          <div class="results-line"><span>${works.length} ${works.length === 1 ? 'obra encontrada' : 'obras encontradas'}</span><span class="results-hint">CAPAS E AVALIAÇÕES</span></div>
          ${works.length ? `<div class="works-grid">${works.map(renderCard).join('')}</div>` : renderEmptyState()}
        </section>

        <footer class="page-footer">
          <div class="footer-signature"><span>ESTANTE — UM ARQUIVO EM CONSTANTE CONSTRUÇÃO.</span><span>SEUS REGISTROS, SUAS MEMÓRIAS.</span></div>
          <section class="credits-section" aria-labelledby="credits-title">
            <p class="eyebrow" id="credits-title">FONTES E CRÉDITOS</p>
            <div class="credits-grid">
              <div class="credit-item credit-tmdb">
                <a href="https://www.themoviedb.org" target="_blank" rel="noreferrer" aria-label="The Movie Database (TMDB)">
                  <img src="https://www.themoviedb.org/assets/2/v4/logos/blue_long_2.svg" alt="The Movie Database (TMDB)" loading="lazy" />
                </a>
                <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
              </div>
              <div class="credit-item"><strong>RAWG</strong><p>Dados e imagens de jogos podem ser fornecidos pela <a href="https://rawg.io/" target="_blank" rel="noreferrer">RAWG</a>.</p></div>
              <div class="credit-item"><strong>Google Books</strong><p>Metadados e capas de livros podem ser fornecidos pelo <a href="https://books.google.com/" target="_blank" rel="noreferrer">Google Books</a>.</p></div>
              <div class="credit-item"><strong>AniList</strong><p>Informações de anime e mangá podem ser fornecidas pela <a href="https://anilist.co/" target="_blank" rel="noreferrer">AniList</a>.</p></div>
            </div>
          </section>
        </footer>
      </main>
    </div>
    <div id="dialog-root"></div>
    <div id="toast-root" aria-live="polite"></div>
  `;

  bindEvents();
}

function renderCard(work) {
  const category = categoryLabel(work.category);
  const cover = work.coverUrl
    ? `<img src="${escapeHtml(work.coverUrl)}" alt="Capa de ${escapeHtml(work.title)}" loading="lazy" referrerpolicy="no-referrer" />`
    : `<div class="cover-placeholder placeholder-${work.category}"><span class="placeholder-symbol">${escapeHtml(category.slice(0, 1).toUpperCase())}</span><span class="placeholder-title">${escapeHtml(work.title)}</span><span class="placeholder-category">${escapeHtml(category)}</span></div>`;

  return `
    <article class="work-card">
      <div class="cover-frame">
        ${cover}
        ${work.rating !== null ? `<span class="rating-pill"><span>★</span> ${ratingLabel(work.rating)}</span>` : '<span class="rating-pill unrated">SEM NOTA</span>'}
        ${work.needsCategoryReview ? '<span class="category-review-pill">REVISAR TIPO</span>' : ''}
        <div class="card-overlay"><button type="button" class="card-action" data-edit="${escapeHtml(work.id)}" aria-label="Editar ${escapeHtml(work.title)}">Editar obra ↗</button></div>
      </div>
      <div class="work-meta"><span class="work-category">${escapeHtml(category)}</span><span class="work-date">${dateLabel(work.completedAt)}</span></div>
      <h3 title="${escapeHtml(work.title)}">${escapeHtml(work.title)}</h3>
      ${work.creator ? `<p class="work-creator">${escapeHtml(work.creator)}${work.year ? ` · ${escapeHtml(work.year)}` : ''}</p>` : '<p class="work-creator muted-creator">Registro pessoal</p>'}
    </article>
  `;
}

function renderEmptyState() {
  const noItems = state.catalog.works.length === 0;
  return `
    <div class="empty-state">
      <div class="empty-illustration"><span>✳</span><span>▧</span><span>✦</span></div>
      <p class="eyebrow">${noItems ? 'O COMEÇO DO SEU ACERVO' : 'NENHUM RESULTADO'}</p>
      <h3>${noItems ? 'Toda coleção começa com uma obra.' : 'Não encontramos essa obra.'}</h3>
      <p>${noItems ? 'Adicione seu primeiro livro, filme, jogo ou qualquer outra obra que queira guardar.' : 'Tente mudar a busca ou selecionar outra categoria.'}</p>
      ${noItems ? '<button class="button button-primary" id="empty-add-button" type="button">＋ Adicionar primeira obra</button>' : '<button class="button button-quiet" id="clear-filters" type="button">Limpar filtros</button>'}
    </div>
  `;
}

function getVisibleWorks() {
  const query = state.search.trim().toLocaleLowerCase('pt-BR');
  const works = state.catalog.works.filter((work) => {
    const matchesCategory = state.category === 'todos' || work.category === state.category;
    const matchesReview = !state.reviewOnly || work.needsCategoryReview;
    const searchable = `${work.title} ${work.creator} ${work.notes}`.toLocaleLowerCase('pt-BR');
    return matchesCategory && matchesReview && (!query || searchable.includes(query));
  });

  return works.sort((a, b) => {
    if (state.sort === 'nota') return (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title, 'pt-BR');
    if (state.sort === 'titulo') return a.title.localeCompare(b.title, 'pt-BR');
    return (b.completedAt || '').localeCompare(a.completedAt || '') || a.title.localeCompare(b.title, 'pt-BR');
  });
}

function bindEvents() {
  document.querySelector('#add-button')?.addEventListener('click', () => openEditor());
  document.querySelector('#empty-add-button')?.addEventListener('click', () => openEditor());
  document.querySelector('#api-settings-button')?.addEventListener('click', openApiSettings);
  document.querySelector('#export-button')?.addEventListener('click', exportCurrentCatalog);
  document.querySelector('[data-export-local-draft]')?.addEventListener('click', exportCurrentCatalog);
  document.querySelector('[data-discard-local-draft]')?.addEventListener('click', discardLocalDraft);
  document.querySelector('[data-restore-local-draft]')?.addEventListener('click', restoreConflictingDraft);
  document.querySelector('#import-button')?.addEventListener('click', () => document.querySelector('#import-file').click());
  document.querySelector('#import-file')?.addEventListener('change', handleImport);
  document.querySelector('#search-input')?.addEventListener('input', (event) => {
    const selection = event.target.selectionStart;
    state.search = event.target.value;
    render();
    const input = document.querySelector('#search-input');
    input.focus();
    input.setSelectionRange(selection, selection);
  });
  document.querySelector('#sort-select')?.addEventListener('change', (event) => {
    state.sort = event.target.value;
    render();
  });
  document.querySelectorAll('[data-category]').forEach((button) => button.addEventListener('click', () => {
    state.category = button.dataset.category;
    state.reviewOnly = false;
    render();
  }));
  document.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => openEditor(button.dataset.edit)));
  document.querySelector('#clear-filters')?.addEventListener('click', () => {
    state.search = '';
    state.category = 'todos';
    state.reviewOnly = false;
    render();
  });
  document.querySelector('#review-categories-button')?.addEventListener('click', () => {
    state.category = 'todos';
    state.reviewOnly = true;
    render();
    document.querySelector('#colecao')?.scrollIntoView({ behavior: 'smooth' });
  });
  document.querySelector('[data-review-filter]')?.addEventListener('click', () => {
    state.reviewOnly = false;
    render();
  });
  document.querySelectorAll('[data-nav]').forEach((button) => button.addEventListener('click', () => {
    document.querySelectorAll('[data-nav]').forEach((item) => item.classList.toggle('active', item === button));
    document.querySelector('#colecao')?.scrollIntoView({ behavior: 'smooth' });
  }));
}

function openEditor(id = null) {
  const existing = id ? state.catalog.works.find((work) => work.id === id) : null;
  state.editingId = id;
  state.coverResults = [];
  state.selectedImageSource = existing?.imageSource || null;
  state.categoryChanged = false;
  const root = document.querySelector('#dialog-root');
  root.innerHTML = `
    <div class="dialog-backdrop" data-close-dialog>
      <section class="editor-dialog" role="dialog" aria-modal="true" aria-labelledby="editor-title">
        <div class="dialog-heading"><div><p class="eyebrow">ACERVO PESSOAL</p><h2 id="editor-title">${existing ? 'Editar obra' : 'Adicionar obra'}</h2></div><button class="icon-button" type="button" data-close-dialog aria-label="Fechar">×</button></div>
        <form id="work-form">
          <div class="form-grid">
            <label class="form-field field-full"><span>Título <b>*</b></span><input name="title" required maxlength="180" placeholder="Nome da obra" value="${escapeHtml(existing?.title || '')}" /></label>
            <label class="form-field"><span>Categoria <b>*</b></span><select name="category" required>${CATEGORIES.map((category) => `<option value="${category.value}" ${existing?.category === category.value ? 'selected' : ''}>${escapeHtml(category.label)}</option>`).join('')}</select></label>
            <label class="form-field"><span>Nota (0 a 5)</span><select name="rating"><option value="">Ainda não avaliada</option>${Array.from({ length: 11 }, (_, index) => index * 0.5).reverse().map((value) => `<option value="${value}" ${existing?.rating === value ? 'selected' : ''}>${value.toFixed(1).replace('.', ',')}</option>`).join('')}</select></label>
            <label class="form-field"><span>Data de conclusão</span><input name="completedAt" type="date" value="${escapeHtml(existing?.completedAt || '')}" />${existing?.sourceDateText ? `<small>Data original no PDF: ${escapeHtml(existing.sourceDateText)}</small>` : ''}</label>
            <label class="form-field"><span>Autor / criador</span><input name="creator" maxlength="140" placeholder="Opcional" value="${escapeHtml(existing?.creator || '')}" /></label>
            <label class="form-field"><span>Ano</span><input name="year" inputmode="numeric" maxlength="4" placeholder="Ex.: 2026" value="${escapeHtml(existing?.year || '')}" /></label>
            <div class="field-full cover-search-block">
              <div><strong>Referência visual</strong><p>Pesquise uma capa, pôster ou imagem e escolha o resultado correspondente à edição que você consumiu.</p></div>
              <button class="button button-secondary" id="cover-search-button" type="button"><span>⌕</span> Buscar capa automaticamente</button>
              <div id="cover-search-panel" class="cover-search-panel" aria-live="polite"></div>
            </div>
            <label class="form-field field-full"><span>Endereço da capa ou pôster</span><input name="coverUrl" type="url" placeholder="https://..." value="${escapeHtml(existing?.coverUrl || '')}" /><small>Também é possível inserir uma URL manualmente. A imagem escolhida e a origem ficam salvas no rascunho deste navegador e no JSON exportado.</small></label>
            <label class="form-field field-full"><span>Anotações pessoais</span><textarea name="notes" rows="4" maxlength="12000" placeholder="O que você gostaria de registrar sobre esta obra?">${escapeHtml(existing?.notes || '')}</textarea></label>
          </div>
          <div class="dialog-footer">
            ${existing ? '<button class="button button-danger" id="delete-work" type="button">Excluir obra</button>' : '<span class="form-required">* Campos obrigatórios</span>'}
            <div class="dialog-actions"><button class="button button-quiet" type="button" data-close-dialog>Cancelar</button><button class="button button-primary" type="submit">Salvar no catálogo</button></div>
          </div>
        </form>
      </section>
    </div>
  `;

  root.querySelectorAll('[data-close-dialog]').forEach((element) => element.addEventListener('click', (event) => {
    if (event.target === element || element.classList.contains('icon-button') || element.tagName === 'BUTTON') closeEditor();
  }));
  root.querySelector('#work-form').addEventListener('submit', handleSave);
  root.querySelector('#delete-work')?.addEventListener('click', () => deleteWork(id));
  root.querySelector('#cover-search-button')?.addEventListener('click', handleCoverSearch);
  root.querySelector('[name="coverUrl"]')?.addEventListener('input', () => { state.selectedImageSource = null; });
  root.querySelector('[name="category"]')?.addEventListener('change', () => {
    state.categoryChanged = true;
    state.selectedImageSource = null;
    state.coverResults = [];
    root.querySelector('#cover-search-panel').innerHTML = '';
  });
  root.querySelector('[name="title"]')?.focus();
}

function closeEditor() {
  document.querySelector('#dialog-root').innerHTML = '';
  state.editingId = null;
  state.coverResults = [];
  state.selectedImageSource = null;
}

async function handleCoverSearch() {
  const root = document.querySelector('#dialog-root');
  const form = root.querySelector('#work-form');
  if (!form) return;
  const query = form.elements.title.value.trim();
  const category = form.elements.category.value;
  const button = root.querySelector('#cover-search-button');
  const panel = root.querySelector('#cover-search-panel');
  if (!query) {
    showToast('Digite o título da obra antes de pesquisar.', 'error');
    form.elements.title.focus();
    return;
  }

  button.disabled = true;
  button.innerHTML = '<span class="mini-spinner"></span> Pesquisando...';
  panel.innerHTML = '<p class="search-status">Consultando as fontes de imagem disponíveis...</p>';
  try {
    const response = await searchArtwork({ query, category, credentials: state.apiKeys });
    state.coverResults = response.results;
    if (!response.results.length) {
      panel.innerHTML = `
        <div class="search-empty"><strong>Nenhuma capa encontrada.</strong><span>Tente outro título, confira a categoria ou insira uma URL manualmente.</span></div>
        ${renderSearchWarnings(response.warnings)}
      `;
    } else {
      panel.innerHTML = `
        <div class="cover-results-heading"><strong>${response.results.length} ${response.results.length === 1 ? 'resultado' : 'resultados'} encontrados</strong><span>Selecione a imagem correta</span></div>
        <div class="cover-results-grid">${response.results.map((item, index) => renderCoverResult(item, index)).join('')}</div>
        ${renderSearchWarnings(response.warnings)}
        <p class="provider-attribution">Imagens e metadados são fornecidos pelos serviços indicados em cada resultado. Confira a correspondência antes de salvar.</p>
      `;
      panel.querySelectorAll('[data-cover-result]').forEach((resultButton) => {
        resultButton.addEventListener('click', () => selectCover(Number(resultButton.dataset.coverResult)));
      });
    }
    panel.querySelector('[data-open-api-settings]')?.addEventListener('click', openApiSettings);
  } catch (error) {
    panel.innerHTML = `<div class="search-empty search-error"><strong>Não foi possível pesquisar.</strong><span>${escapeHtml(error.message)}</span><span>Você pode configurar as fontes pelo botão “Fontes de imagem” no topo da estante.</span></div>`;
  } finally {
    button.disabled = false;
    button.innerHTML = '<span>⌕</span> Buscar capa automaticamente';
  }
}

function renderCoverResult(item, index) {
  return `
    <button class="cover-result" type="button" data-cover-result="${index}">
      <span class="cover-result-image"><img src="${escapeHtml(item.coverUrl)}" alt="Capa: ${escapeHtml(item.title)}" loading="lazy" /></span>
      <span class="cover-result-copy"><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.creator || item.year || 'Sem informação complementar')}</small><small class="cover-result-provider">${escapeHtml(item.provider)}${item.year ? ` · ${escapeHtml(item.year)}` : ''}</small></span>
      <span class="cover-result-select">Usar imagem</span>
    </button>
  `;
}

function renderSearchWarnings(warnings = []) {
  if (!warnings.length) return '';
  const needsCredentials = warnings.some((warning) => /Read Access Token|chave da RAWG/i.test(warning));
  return `<div class="search-warnings"><strong>Algumas fontes não responderam:</strong><ul>${warnings.map((warning) => `<li>${escapeHtml(warning)}</li>`).join('')}</ul>${needsCredentials ? '<button class="text-button" type="button" data-open-api-settings>Configurar fontes de imagem</button>' : ''}</div>`;
}

function selectCover(index) {
  const item = state.coverResults[index];
  const form = document.querySelector('#work-form');
  if (!item || !form) return;
  form.elements.coverUrl.value = item.coverUrl;
  if (!form.elements.creator.value.trim() && item.creator) form.elements.creator.value = item.creator;
  if (!form.elements.year.value.trim() && item.year) form.elements.year.value = item.year;
  state.selectedImageSource = {
    provider: item.provider,
    providerKey: item.providerKey,
    externalId: item.externalId,
    externalUrl: item.externalUrl,
    selectedAt: new Date().toISOString(),
  };
  document.querySelectorAll('.cover-result').forEach((button, buttonIndex) => {
    button.classList.toggle('selected', buttonIndex === index);
  });
  showToast(`Imagem selecionada de ${item.provider}. Salve a obra para incluí-la no JSON.`);
}

function openApiSettings() {
  const root = document.querySelector('#dialog-root');
  const editorForm = root.querySelector('#work-form');
  const editorDraft = editorForm ? Object.fromEntries(new FormData(editorForm).entries()) : null;
  const previousEditingId = state.editingId;
  const previousImageSource = state.selectedImageSource;
  const previousCategoryChanged = state.categoryChanged;

  const resumeEditor = () => {
    root.innerHTML = '';
    if (!editorDraft) return;
    openEditor(previousEditingId);
    const form = root.querySelector('#work-form');
    for (const [name, value] of Object.entries(editorDraft)) {
      if (form?.elements?.[name]) form.elements[name].value = value;
    }
    state.selectedImageSource = previousImageSource;
    state.categoryChanged = previousCategoryChanged;
  };

  root.innerHTML = `
    <div class="dialog-backdrop" data-close-settings>
      <section class="editor-dialog api-dialog" role="dialog" aria-modal="true" aria-labelledby="api-settings-title">
        <div class="dialog-heading"><div><p class="eyebrow">INTEGRAÇÕES EXTERNAS</p><h2 id="api-settings-title">Fontes de imagem</h2></div><button class="icon-button" type="button" data-close-settings aria-label="Fechar">×</button></div>
        <div class="api-intro"><p>Google Books e AniList funcionam sem chave. Para consultar filmes, séries e jogos, informe suas credenciais pessoais.</p><p><strong>Privacidade:</strong> as chaves ficam apenas no armazenamento local deste navegador. Não são incluídas em <code>obras.json</code> nem no repositório GitHub. Você precisará configurá-las novamente em outro navegador ou dispositivo.</p><p>Como o site é estático, as credenciais são usadas pelo navegador nas consultas. Não coloque chaves no código-fonte nem em arquivos commitados.</p></div>
        <form id="api-settings-form" class="api-settings-form">
          <label class="form-field"><span>TMDB — API Read Access Token</span><input name="tmdbToken" type="password" autocomplete="off" spellcheck="false" placeholder="Cole o Read Access Token" value="${escapeHtml(state.apiKeys.tmdbToken)}" /><small>Necessário para pesquisar filmes e séries. <a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noreferrer">Solicitar credencial no TMDB ↗</a></small></label>
          <label class="form-field"><span>RAWG — API Key</span><input name="rawgKey" type="password" autocomplete="off" spellcheck="false" placeholder="Cole sua chave da RAWG" value="${escapeHtml(state.apiKeys.rawgKey)}" /><small>Necessária para pesquisar jogos. <a href="https://rawg.io/apidocs" target="_blank" rel="noreferrer">Solicitar credencial na RAWG ↗</a></small></label>
          <div class="api-attribution"><strong>Atribuição dos serviços</strong><p>O TMDB exige o logotipo aprovado e o aviso de atribuição na seção de créditos do aplicativo. A RAWG exige um link ativo para seu site nas páginas que utilizam seus dados.</p></div>
          <div class="dialog-footer"><button class="button button-danger" id="clear-api-settings" type="button">Limpar chaves</button><div class="dialog-actions"><button class="button button-quiet" type="button" data-close-settings>Cancelar</button><button class="button button-primary" type="submit">Salvar neste navegador</button></div></div>
        </form>
      </section>
    </div>
  `;
  root.querySelectorAll('[data-close-settings]').forEach((element) => element.addEventListener('click', (event) => {
    if (event.target === element || element.classList.contains('icon-button') || element.tagName === 'BUTTON') resumeEditor();
  }));
  root.querySelector('#api-settings-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    state.apiKeys = saveApiSettings({ tmdbToken: form.get('tmdbToken'), rawgKey: form.get('rawgKey') });
    resumeEditor();
    showToast('Configurações de API salvas neste navegador.');
  });
  root.querySelector('#clear-api-settings')?.addEventListener('click', () => {
    clearApiSettings();
    state.apiKeys = { tmdbToken: '', rawgKey: '' };
    resumeEditor();
    showToast('Chaves removidas deste navegador.');
  });
}
function handleSave(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const title = String(form.get('title') || '').trim();
  const ratingValue = form.get('rating');
  const year = String(form.get('year') || '').trim();
  if (year && !/^\d{4}$/.test(year)) {
    showToast('Informe o ano com quatro algarismos.', 'error');
    return;
  }

  const existing = state.editingId ? state.catalog.works.find((item) => item.id === state.editingId) : null;
  try {
    const work = normalizeWork({
      id: state.editingId || createId(),
      title,
      category: form.get('category'),
      rating: ratingValue === '' ? null : Number(ratingValue),
      completedAt: form.get('completedAt'),
      sourceDateText: existing?.sourceDateText || '',
      creator: form.get('creator'),
      year,
      coverUrl: form.get('coverUrl'),
      notes: form.get('notes'),
      source: existing?.source || null,
      imageSource: state.selectedImageSource || (form.get('coverUrl') === existing?.coverUrl ? existing?.imageSource : null),
      needsCategoryReview: form.get('category') === 'outro' && !state.categoryChanged && Boolean(existing?.needsCategoryReview),
    });

    if (state.editingId) {
      state.catalog.works = state.catalog.works.map((item) => item.id === state.editingId ? work : item);
    } else {
      state.catalog.works = [work, ...state.catalog.works];
    }
    persistCurrentCatalog();
    closeEditor();
    render();
    showToast('Alteração pronta para exportar em obras.json.');
  } catch (error) {
    showToast(error.message || 'Não foi possível salvar a obra.', 'error');
  }
}

function deleteWork(id) {
  const work = state.catalog.works.find((item) => item.id === id);
  if (!work || !window.confirm(`Excluir "${work.title}" do catálogo atual?`)) return;
  state.catalog.works = state.catalog.works.filter((item) => item.id !== id);
  persistCurrentCatalog();
  closeEditor();
  render();
  showToast('Obra removida. Exporte o JSON para confirmar a alteração no repositório.');
}

async function handleImport(event) {
  const [file] = event.target.files || [];
  if (!file) return;
  try {
    const imported = await parseCatalogFile(file);
    const confirmed = window.confirm(`O arquivo contém ${imported.works.length} obras. Substituir o catálogo exibido? Esta ação não altera o repositório até você exportar e enviar o arquivo atualizado.`);
    if (confirmed) {
      state.catalog = imported;
      state.search = '';
      state.category = 'todos';
      state.reviewOnly = false;
      persistCurrentCatalog();
      render();
      showToast('Catálogo importado e salvo automaticamente neste navegador.');
    }
  } catch (error) {
    showToast(error.message || 'Não foi possível importar o arquivo.', 'error');
  } finally {
    event.target.value = '';
  }
}

let toastTimer;
function showToast(message, kind = 'success') {
  const root = document.querySelector('#toast-root');
  if (!root) return;
  root.innerHTML = `<div class="toast ${kind === 'error' ? 'toast-error' : ''}">${kind === 'error' ? '!' : '✓'} <span>${escapeHtml(message)}</span></div>`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { root.innerHTML = ''; }, 4200);
}

function renderPersistenceNotice() {
  const savedLabel = state.persistence.savedAt
    ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(state.persistence.savedAt))
    : 'agora';

  if (state.persistence.status === 'active') {
    return `
      <section class="persistence-notice persistence-active" aria-live="polite">
        <div class="persistence-copy"><strong>✓ Alterações salvas automaticamente neste navegador</strong><span>Último salvamento: ${escapeHtml(savedLabel)}. As capas escolhidas também foram registradas no catálogo como URLs e referências das fontes.</span><small>Para publicar as alterações para todos os visitantes, exporte o JSON e atualize <code>public/data/obras.json</code> no GitHub.</small></div>
        <div class="persistence-actions"><button class="button button-secondary" type="button" data-export-local-draft>Exportar para GitHub</button><button class="text-button" type="button" data-discard-local-draft>Descartar rascunho</button></div>
      </section>
    `;
  }

  if (state.persistence.status === 'conflict') {
    const count = state.persistence.conflictingDraft?.catalog?.works?.length || 0;
    const conflictDate = state.persistence.conflictingDraft?.savedAt
      ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(state.persistence.conflictingDraft.savedAt))
      : 'data desconhecida';
    return `
      <section class="persistence-notice persistence-conflict" aria-live="polite">
        <div class="persistence-copy"><strong>Há um rascunho local de outra versão do catálogo</strong><span>O repositório publicado foi atualizado desde o último salvamento deste navegador. O rascunho antigo foi preservado (${count} obras; ${escapeHtml(conflictDate)}).</span><small>Escolha recuperar o rascunho local ou descartá-lo e continuar com a versão publicada. Recuperar o rascunho substitui o catálogo atual na sessão.</small></div>
        <div class="persistence-actions"><button class="button button-secondary" type="button" data-restore-local-draft>Recuperar meu rascunho</button><button class="text-button" type="button" data-discard-local-draft>Descartar rascunho</button></div>
      </section>
    `;
  }

  if (state.persistence.status === 'error') {
    return `<section class="persistence-notice persistence-conflict"><div class="persistence-copy"><strong>Não foi possível salvar automaticamente</strong><span>${escapeHtml(state.persistence.error || 'O armazenamento local não está disponível.')}</span><small>Exporte o JSON para guardar suas alterações.</small></div><div class="persistence-actions"><button class="button button-secondary" type="button" data-export-local-draft>Exportar JSON</button></div></section>`;
  }
  return '';
}

function persistCurrentCatalog() {
  try {
    const draft = saveLocalDraft(state.catalog, state.publishedFingerprint);
    state.persistence = { status: 'active', savedAt: draft.savedAt, conflictingDraft: null, error: null };
  } catch (error) {
    state.persistence = { ...state.persistence, status: 'error', error: error.message };
  }
}

function exportCurrentCatalog() {
  const exportData = downloadCatalog(state.catalog);
  if (state.persistence.status === 'active') markLocalDraftExported(exportData);
  showToast('obras.json baixado. Substitua public/data/obras.json no repositório e faça commit + push.');
}

function discardLocalDraft() {
  if (!window.confirm('Descartar o rascunho salvo neste navegador e voltar à versão publicada do GitHub?')) return;
  clearLocalDraft();
  state.catalog = state.publishedCatalog;
  state.persistence = { status: 'none', savedAt: null, conflictingDraft: null, error: null };
  render();
  showToast('Rascunho local descartado. A versão publicada foi restaurada.');
}

function restoreConflictingDraft() {
  const draft = state.persistence.conflictingDraft || loadLocalDraft();
  if (!draft?.catalog) {
    showToast('Não foi possível recuperar o rascunho local.', 'error');
    return;
  }
  if (!window.confirm('Recuperar o rascunho antigo? Ele substituirá a versão publicada nesta sessão. Exporte e revise o JSON antes de enviá-lo ao GitHub.')) return;
  try {
    state.catalog = normalizeDraftCatalog(draft.catalog);
    persistCurrentCatalog();
    render();
    showToast('Rascunho recuperado e salvo neste navegador.');
  } catch (error) {
    showToast(error.message, 'error');
  }
}

async function start() {
  app.innerHTML = '<div class="loading-screen"><span class="loading-mark">e.</span><p>Preparando sua estante...</p></div>';
  state.apiKeys = loadApiSettings();
  try {
    const publishedCatalog = await loadCatalog();
    state.publishedCatalog = publishedCatalog;
    state.publishedFingerprint = fingerprintCatalog(publishedCatalog);
    const draft = loadLocalDraft();

    if (draft?.exportedFingerprint && draft.exportedFingerprint === state.publishedFingerprint) {
      // The exported local draft has reached GitHub Pages; remove the now-synced copy.
      clearLocalDraft();
      state.catalog = publishedCatalog;
    } else if (draft && draft.baseFingerprint === state.publishedFingerprint) {
      state.catalog = normalizeDraftCatalog(draft.catalog);
      state.persistence = { status: 'active', savedAt: draft.savedAt || null, conflictingDraft: null, error: null };
    } else if (draft) {
      // Keep the old draft intact and ask before replacing either version.
      state.catalog = publishedCatalog;
      state.persistence = { status: 'conflict', savedAt: draft.savedAt || null, conflictingDraft: draft, error: null };
    } else {
      state.catalog = publishedCatalog;
    }
    render();
  } catch (error) {
    app.innerHTML = `<main class="load-error"><span class="brand-mark">e.</span><p class="eyebrow">ERRO AO ABRIR O ACERVO</p><h1>Não foi possível carregar as obras.</h1><p>${escapeHtml(error.message)}</p><p>Verifique se <code>public/data/obras.json</code> existe e contém um array chamado <code>works</code>.</p></main>`;
  }
}

start();
