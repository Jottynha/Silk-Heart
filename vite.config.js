import { defineConfig } from 'vite';

// GitHub Pages usa /nome-do-repositorio/ em sites de projeto e / em sites de usuário.
const [owner, repositoryName] = process.env.GITHUB_REPOSITORY?.split('/') || [];
const isUserSite = repositoryName?.toLowerCase() === `${owner?.toLowerCase()}.github.io`;
const base = process.env.GITHUB_ACTIONS && repositoryName && !isUserSite
  ? `/${repositoryName}/`
  : '/';

export default defineConfig({ base });
