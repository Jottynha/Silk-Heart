import './style.css';
import {
  CATEGORIES,
  createId,
  downloadCatalog,
  loadCatalog,
  normalizeWork,
  parseCatalogFile,
} from './services/catalog.js';

const app = document.querySelector('#app');
const state = {
  catalog: { schemaVersion: 1, updatedAt: null, works: [] },
  search: '',
  category: 'todos',
  sort: 'recentes',
  editingId: null,
};

const categoryLabel = (value) => CATEGORIES.find((item) => item.value === value)?.label || 'Outros';
const dateLabel = (value) => value ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`)) : 'Sem data';
const ratingLabel = (value) => value === null || value === undefined ? 'Sem nota' : Number(value).toFixed(1).replace('.', ',');

function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function render() {
  const works = getVisibleWorks();
  const rated = state.catalog.works.filter((work) => work.rating !== null);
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
            <button class="nav-item ${state.category === category.value ? 'active' : ''}" type="button" data-category="${category.value}">
              <span class="category-dot dot-${category.value}"></span>${escapeHtml(category.label)}
            </button>
          `).join('')}
        </nav>
        <div class="sidebar-bottom">
          <div class="private-note"><span class="lock-mark">◇</span><div><strong>Seu acervo</strong><small>Dados versionados no GitHub</small></div></div>
          <small class="sidebar-version">ESTANTE · VERSÃO 1.0</small>
        </div>
      </aside>

      <main class="main-content">
        <header class="topbar">
          <div class="breadcrumb"><span>ACERVO PESSOAL</span><span class="breadcrumb-separator">/</span><strong>VISÃO GERAL</strong></div>
          <div class="top-actions">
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
            <button class="filter-chip ${state.category === 'todos' ? 'selected' : ''}" data-category="todos" type="button">Todas</button>
            ${CATEGORIES.map((category) => `<button class="filter-chip ${state.category === category.value ? 'selected' : ''}" data-category="${category.value}" type="button">${escapeHtml(category.label)}</button>`).join('')}
          </div>
          <div class="results-line"><span>${works.length} ${works.length === 1 ? 'obra encontrada' : 'obras encontradas'}</span><span class="results-hint">CAPAS E AVALIAÇÕES</span></div>
          ${works.length ? `<div class="works-grid">${works.map(renderCard).join('')}</div>` : renderEmptyState()}
        </section>

        <footer class="page-footer"><span>ESTANTE — UM ARQUIVO EM CONSTANTE CONSTRUÇÃO.</span><span>SEUS REGISTROS, SUAS MEMÓRIAS.</span></footer>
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
    const searchable = `${work.title} ${work.creator} ${work.notes}`.toLocaleLowerCase('pt-BR');
    return matchesCategory && (!query || searchable.includes(query));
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
  document.querySelector('#export-button')?.addEventListener('click', () => {
    downloadCatalog(state.catalog);
    showToast('Arquivo obras.json exportado.');
  });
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
    render();
  }));
  document.querySelectorAll('[data-edit]').forEach((button) => button.addEventListener('click', () => openEditor(button.dataset.edit)));
  document.querySelector('#clear-filters')?.addEventListener('click', () => {
    state.search = '';
    state.category = 'todos';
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
            <label class="form-field"><span>Data de conclusão</span><input name="completedAt" type="date" value="${escapeHtml(existing?.completedAt || '')}" /></label>
            <label class="form-field"><span>Autor / criador</span><input name="creator" maxlength="140" placeholder="Opcional" value="${escapeHtml(existing?.creator || '')}" /></label>
            <label class="form-field"><span>Ano</span><input name="year" inputmode="numeric" maxlength="4" placeholder="Ex.: 2026" value="${escapeHtml(existing?.year || '')}" /></label>
            <label class="form-field field-full"><span>Endereço da capa ou pôster</span><input name="coverUrl" type="url" placeholder="https://..." value="${escapeHtml(existing?.coverUrl || '')}" /><small>Por enquanto, você pode colar um endereço de imagem. A busca automática será integrada depois.</small></label>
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
  root.querySelector('[name="title"]')?.focus();
}

function closeEditor() {
  document.querySelector('#dialog-root').innerHTML = '';
  state.editingId = null;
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

  try {
    const work = normalizeWork({
      id: state.editingId || createId(),
      title,
      category: form.get('category'),
      rating: ratingValue === '' ? null : Number(ratingValue),
      completedAt: form.get('completedAt'),
      creator: form.get('creator'),
      year,
      coverUrl: form.get('coverUrl'),
      notes: form.get('notes'),
    });

    if (state.editingId) {
      state.catalog.works = state.catalog.works.map((item) => item.id === state.editingId ? work : item);
    } else {
      state.catalog.works = [work, ...state.catalog.works];
    }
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
      render();
      showToast('Catálogo importado. Exporte o JSON para atualizar o repositório.');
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

async function start() {
  app.innerHTML = '<div class="loading-screen"><span class="loading-mark">e.</span><p>Preparando sua estante...</p></div>';
  try {
    state.catalog = await loadCatalog();
    render();
  } catch (error) {
    app.innerHTML = `<main class="load-error"><span class="brand-mark">e.</span><p class="eyebrow">ERRO AO ABRIR O ACERVO</p><h1>Não foi possível carregar as obras.</h1><p>${escapeHtml(error.message)}</p><p>Verifique se <code>public/data/obras.json</code> existe e contém um array chamado <code>works</code>.</p></main>`;
  }
}

start();
