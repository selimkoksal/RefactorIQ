import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

// The Web API listens on http://localhost:5080 during development.
// Proxying keeps every request same-origin, exactly like the built SPA served by the API.
const apiTarget = 'http://localhost:5080';
const proxy = {
  '/api': apiTarget,
  '/health': apiTarget,
  '/swagger': apiTarget,
};

const CDN_HOSTS = /cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com|fonts\.googleapis\.com|fonts\.gstatic\.com/;
const TEXT_ASSET = /\.(js|css|html)$/;

/**
 * Enforces the offline rule at build time.
 *  1. @monaco-editor/loader contains a default CDN address for Monaco. It is never used, because
 *     components/editor/monacoSetup.ts hands the loader our bundled Monaco — but the string is
 *     replaced anyway, so the build output contains no CDN address at all.
 *  2. The build fails if any emitted script, stylesheet or page still mentions a known CDN host.
 */
function offlineGuard(): Plugin {
  return {
    name: 'refactoriq-offline-guard',
    apply: 'build',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('/@monaco-editor/loader/') || !CDN_HOSTS.test(code)) {
        return null;
      }
      return {
        code: code.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/monaco-editor@[^'"`]+/g, '/monaco-is-bundled-locally'),
        map: null,
      };
    },
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (!TEXT_ASSET.test(file.fileName)) {
          continue;
        }
        const text = file.type === 'chunk' ? file.code : Buffer.from(file.source).toString('utf8');
        const match = CDN_HOSTS.exec(text);
        if (match) {
          this.error(`Offline rule violated: ${file.fileName} references the CDN host "${match[0]}".`);
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), offlineGuard()],
  server: {
    port: 5173,
    strictPort: true,
    proxy,
  },
  preview: {
    port: 5173,
    strictPort: true,
    proxy,
  },
  worker: {
    format: 'es',
  },
  build: {
    outDir: 'dist',
    // Monaco is bundled locally (offline rule) and only loaded by the pages that show an editor,
    // so that one chunk is expected to be large. The bundler names it after the first shared module
    // that imports it (useOutcomeToast-*.js). Forcing a "monaco" chunk group was tried and rejected:
    // it made the entry chunk import Monaco, so every page would download it.
    chunkSizeWarningLimit: 6000,
  },
});
