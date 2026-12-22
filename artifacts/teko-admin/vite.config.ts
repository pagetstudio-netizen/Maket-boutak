import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

const isPleskBuild = process.env.TEKO_ADMIN_PLESK_BUILD === '1';
const adminAssetBase = isPleskBuild ? '/__teko-admin-assets__/' : basePath;
const adminRouteBase = '';
const developmentPlugins = [];

if (!isPleskBuild && process.env.NODE_ENV !== 'production') {
  const { default: runtimeErrorOverlay } = await import('@replit/vite-plugin-runtime-error-modal');
  developmentPlugins.push(runtimeErrorOverlay());
  if (process.env.REPL_ID !== undefined) {
    developmentPlugins.push(
      await import('@replit/vite-plugin-cartographer').then((m) =>
        m.cartographer({
          root: path.resolve(import.meta.dirname, '..'),
        }),
      ),
      await import('@replit/vite-plugin-dev-banner').then((m) =>
        m.devBanner(),
      ),
    );
  }
}

export default defineConfig({
  base: adminAssetBase,
  define: {
    'import.meta.env.VITE_ADMIN_ROUTE_BASE': JSON.stringify(adminRouteBase),
  },
  plugins: [
    react(),
    tailwindcss(),
    ...developmentPlugins,
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom', '@tanstack/react-query'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: isPleskBuild
      ? path.resolve(import.meta.dirname, '../api-server/teko-api/.teko-admin-build')
      : path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
