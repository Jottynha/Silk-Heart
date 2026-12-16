# Estante — Acervo pessoal

Aplicação estática feita com **Vite + JavaScript**, preparada para publicação no GitHub Pages. O catálogo é mantido em `public/data/obras.json`; não há backend nem banco de dados externo.

## Requisitos

- Node.js 22.12.0 ou superior (necessário para a versão atual do Vite 8).
- npm.

## Rodar localmente

```bash
npm install
npm run dev
```

O Vite exibirá o endereço local no terminal, normalmente `http://localhost:5173/`.

## Gerar e testar a versão de publicação

```bash
npm run build
npm run preview
```

Os arquivos finais ficam na pasta `dist/`.

## Como o catálogo funciona

O arquivo inicial é `public/data/obras.json`:

```json
{
  "schemaVersion": 1,
  "updatedAt": "2026-12-16",
  "works": []
}
```

Cada registro pode conter:

- `id`: identificador único;
- `title`: título da obra;
- `category`: `livro`, `filme`, `serie`, `jogo`, `anime-manga`, `quadrinho`, `musica` ou `outro`;
- `rating`: nota de 0 a 5, em intervalos de 0,5, ou `null`;
- `completedAt`: data no formato `AAAA-MM-DD` ou string vazia;
- `coverUrl`: endereço HTTP(S) da capa;
- `creator`: autor, direção, estúdio ou criador;
- `year`: ano, opcional;
- `notes`: anotações pessoais.

### Fluxo para atualizar o repositório

1. Abra o site e adicione, edite ou remova obras.
2. Clique em **Exportar JSON**. O navegador baixa um arquivo `obras.json` atualizado.
3. Substitua `public/data/obras.json` pelo arquivo exportado.
4. Faça commit e push para a branch `main`.
5. O GitHub Actions gera e publica a versão atualizada no GitHub Pages.

As alterações feitas na interface não gravam diretamente no repositório. Elas ficam na memória da página até serem exportadas. Por isso, exporte o JSON antes de fechar ou atualizar a página.

Para carregar uma cópia de catálogo, use **Importar JSON**. A importação substitui os registros exibidos na sessão atual; ela não altera o arquivo no GitHub até que você exporte e envie o resultado.

## Publicação no GitHub Pages

1. Crie um repositório no GitHub e envie todos os arquivos deste projeto.
2. Mantenha o workflow `.github/workflows/deploy.yml`.
3. Abra **Settings → Pages** no repositório.
4. Em **Build and deployment → Source**, escolha **GitHub Actions**.
5. Envie um commit para `main` ou execute manualmente o workflow na aba **Actions**.

O `vite.config.js` detecta automaticamente o nome do repositório no GitHub Actions e configura o caminho-base para URLs no formato `https://usuario.github.io/nome-do-repositorio/`. Para repositórios de usuário (`usuario.github.io`), usa `/`. Localmente, também usa `/`.

## Estrutura

```text
estante-virtual/
├── .github/workflows/deploy.yml
├── public/
│   ├── data/obras.json
│   └── images/
├── src/
│   ├── services/catalog.js
│   ├── main.js
│   └── style.css
├── index.html
├── package.json
└── vite.config.js
```

## Próximas etapas

- Importar o catálogo existente a partir do PDF e revisar títulos ambíguos.
- Integrar pesquisa de referências visuais por categoria (livros, filmes/séries e jogos).
- Adicionar seleção entre diferentes capas e edições antes de salvar.
