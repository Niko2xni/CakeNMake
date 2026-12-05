import path from 'path';
import { fileURLToPath } from 'url';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { createCakeAiMiddleware } from './server/cakeAiMiddleware.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function cakeAiPlugin(env) {
  const middleware = createCakeAiMiddleware(env);
  return {
    name: 'cake-ai-sandbox-api',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}

export default defineConfig(({ mode }) => {
  // Load all .env variables (including server-side AI keys without VITE_ prefix)
  const env = loadEnv(mode, __dirname, '');
  return {
    plugins: [react(), cakeAiPlugin(env)],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, './src'),
      },
    },
  };
});
