import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Only the legacy endpoint under `/assistant`: the path itself is the Assistant page.
const backendPaths = ['/api', '/assistant/ask'];

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendOrigin = env.VITE_BACKEND_ORIGIN || 'http://localhost:8080';

  return {
    plugins: [react()],
    server: {
      host: '0.0.0.0',
      port: 5173,
      proxy: Object.fromEntries(
        backendPaths.map((path) => [
          path,
          {
            target: backendOrigin,
            changeOrigin: true,
            secure: false,
          },
        ]),
      ),
    },
    build: {
      target: 'es2022',
      // Not published: nginx would serve the .map files to anyone.
      sourcemap: false,
    },
  };
});
