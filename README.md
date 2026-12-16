# Silk Heart — Arquivo pessoal

Aplicação estática feita com **Vite + JavaScript**, preparada para GitHub Pages. O catálogo fica em `public/data/obras.json`; não há backend ou banco de dados externo.

## Identidade visual

A interface usa o nome **Silk Heart** e uma direção visual monocromática inspirada na atmosfera contemplativa e gótica de Hollow Knight: branco, cinza e preto, tipografia serifada, ornamentos sutis e uma grade de capas mais espaçada. A página inicial prioriza a coleção, com filtros compactos e sem os cartões de estatísticas.

## Requisitos

- Node.js 22.12 ou superior (requisito do Vite 8).
- npm.
- Para repetir a importação do PDF: Poppler (`pdftotext`). O catálogo já importado está incluído; essa ferramenta só é necessária se você quiser reconstruí-lo a partir do arquivo PDF.

## Executar localmente

```bash
npm install
npm run dev
```

O Vite mostrará o endereço local, normalmente `http://localhost:5173/`.

Para validar a versão de produção:

```bash
npm run build
npm run preview
```

Os arquivos prontos para hospedagem ficam em `dist/`.

## Catálogo e fluxo de atualização

O arquivo principal é `public/data/obras.json`. Cada obra contém `id`, `title`, `category`, `rating`, `completedAt`, `sourceDateText`, `coverUrl`, `creator`, `year`, `notes`, `source`, `imageSource` e `needsCategoryReview`.

A interface do Silk Heart permite adicionar, editar e excluir obras, pesquisar e filtrar a coleção, procurar capas e selecionar uma referência visual.

### Salvamento automático e publicação

- Cada inclusão, edição, exclusão ou importação é salva automaticamente em um rascunho no `localStorage` do navegador. Ao fechar e abrir o site no mesmo navegador e dispositivo, as alterações continuam disponíveis.
- Quando você escolhe uma capa em uma API, o catálogo guarda o endereço da imagem (`coverUrl`), a fonte, o identificador externo e o link da obra (`imageSource`). Esses dados também ficam no rascunho local.
- Para tornar as alterações públicas e permanentes no site, clique em **Exportar JSON**, substitua `public/data/obras.json` pelo arquivo baixado e faça `git add`, `git commit` e `git push`. O GitHub Actions publica a nova versão.
- Depois que a versão exportada chegar ao Pages, o site reconhece que o rascunho foi sincronizado e remove a cópia local. Se o catálogo remoto mudar antes disso, o site preserva o rascunho antigo e pede que você escolha entre recuperá-lo ou descartá-lo.
- **Importar JSON** carrega outro catálogo e também salva essa versão como rascunho local.

O salvamento automático local não sincroniza navegadores ou dispositivos diferentes. Além disso, `localhost` e `jottynha.github.io` são origens distintas e mantêm rascunhos separados. As credenciais TMDB/RAWG também continuam guardadas localmente no navegador.

### As capas são copiadas para o repositório?

Não. Por padrão, o site salva no catálogo a URL HTTPS e os metadados da imagem escolhida. O arquivo da imagem continua hospedado pelo provedor (Google Books, TMDB, RAWG ou AniList). Isso evita copiar arquivos de terceiros sem necessidade, mas significa que uma capa pode deixar de carregar caso o provedor altere ou remova o endereço. Para manter cópias próprias dentro de `public/images/`, seria necessário um processo adicional para baixar e verificar os arquivos, respeitando as licenças e condições de cada provedor.

## Importação do PDF original

O arquivo `public/data/obras.json` já contém 663 registros extraídos do PDF fornecido. O PDF não especificava explicitamente o tipo de mídia; por isso, os títulos que não puderam ser classificados com segurança foram mantidos em `outro` e marcados com `needsCategoryReview: true`. Use o aviso de revisão na interface para corrigir esses casos.

O importador reutilizável está em `scripts/import_pdf_catalog.py`. Com o Poppler instalado, execute a partir da raiz do projeto:

```bash
python scripts/import_pdf_catalog.py "/caminho/para/seu-catalogo.pdf"
```

Ou indique outro arquivo de saída:

```bash
python scripts/import_pdf_catalog.py "/caminho/para/seu-catalogo.pdf" --output public/data/obras-novo.json
```

A importação preserva o título como aparece no PDF, a nota, a data interpretada quando válida e o texto original da data em `sourceDateText`. Registros sem data continuam sem data. Se a entrada apresentar duas datas, o texto integral é preservado, enquanto `completedAt` recebe a primeira data interpretada para permitir ordenação; revise esses casos manualmente.

## Busca automática de capas

A pesquisa é feita no próprio navegador, sem servidor intermediário:

| Categoria | Serviço | Credencial |
|---|---|---|
| Livros | Google Books | Não é exigida para volumes públicos |
| Filmes e séries | TMDB | Read Access Token |
| Jogos | RAWG | API Key |
| Anime e mangá | AniList | Não é exigida para consultas GraphQL públicas |
| Quadrinhos | Google Books e AniList | Não é exigida |

A categoria **Música** ainda não possui integração automática nesta versão. Para Música e Outros, é possível inserir uma URL de imagem manualmente.

### Configurar credenciais

No site, clique em **Fontes de imagem**. As credenciais do TMDB e da RAWG são guardadas no `localStorage` do navegador e **não** são incorporadas ao JSON, ao pacote de build ou ao repositório. Elas precisam ser cadastradas novamente em outro navegador/dispositivo. Como qualquer código executado no navegador, as chaves podem ser vistas pelo próprio usuário no navegador e nas requisições que ele faz; não use credenciais com privilégios sensíveis.

- [Criar/consultar credencial do TMDB](https://www.themoviedb.org/settings/api)
- [Solicitar API Key da RAWG](https://rawg.io/apidocs)

As integrações podem estar sujeitas a limites, disponibilidade, políticas e alterações dos respectivos serviços. Verifique as condições antes de disponibilizar o site para uso comercial. O plano gratuito da RAWG é destinado a projetos não comerciais/pessoais e exige link ativo para a RAWG nas páginas que utilizam dados. O TMDB oferece sua API gratuitamente para usos não comerciais com atribuição obrigatória.

O rodapé do site inclui o crédito do TMDB e o aviso de atribuição exigido, além dos links dos outros provedores. Não remova esses créditos enquanto usar as respectivas fontes.

## Publicação no GitHub Pages

1. Envie os arquivos do projeto para a branch `main`.
2. Abra **Settings → Pages** e, em **Build and deployment → Source**, selecione **GitHub Actions**.
3. O workflow faz o build em um job, envia o artefato `github-pages` e publica em um segundo job dependente (`needs: build`).
4. Acompanhe a execução na aba **Actions**. O workflow verifica se `dist/index.html` e `dist/assets/` foram gerados antes de enviar o artefato.

O `vite.config.js` configura o caminho-base para repositórios de projeto (`/nome-do-repositorio/`) durante o GitHub Actions. Para repositórios de usuário (`usuario.github.io`), utiliza `/`.

## Estrutura

```text
estante-virtual/
├── .github/workflows/deploy.yml
├── public/data/obras.json
├── scripts/import_pdf_catalog.py
├── src/
│   ├── services/catalog.js
│   ├── services/local-draft.js
│   ├── services/image-search.js
│   ├── main.js
│   └── style.css
├── index.html
├── package.json
└── vite.config.js
```

## Fontes oficiais das APIs

- [Google Books API](https://developers.google.com/books/docs/v1/reference/volumes/list)
- [TMDB API e atribuição](https://developer.themoviedb.org/docs/faq)
- [RAWG API](https://rawg.io/apidocs)
- [AniList GraphQL API](https://docs.anilist.co/guide/graphql/)
