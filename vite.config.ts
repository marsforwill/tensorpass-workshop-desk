import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { Connect, Plugin } from 'vite';
import { handleApi } from './server/http.ts';

const serveApi: Connect.NextHandleFunction = (request, response, next) => {
  handleApi(request, response).then((handled) => {
    if (!handled) next();
  }).catch(next);
};

function deskApi(): Plugin {
  return {
    name: 'workshop-desk-api',
    configureServer: ({ middlewares }) => {
      middlewares.use(serveApi);
    },
    configurePreviewServer: ({ middlewares }) => {
      middlewares.use(serveApi);
    },
  };
}

export default defineConfig({
  plugins: [react(), deskApi()],
});
