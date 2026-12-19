import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

const BUILD_ID = process.env.GITHUB_SHA || String(Date.now());
const APP_VERSION =
  (readFileSync('src/version.ts', 'utf-8').match(/APP_VERSION\s*=\s*'([^']+)'/) || [])[1] || 'v1.0.0';

function versionFile() {
  return {
    name: 'zwift-chronik-version-file',
    apply: 'build' as const,
    generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: string }) => string }) {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: JSON.stringify(
          {
            version: APP_VERSION,
            build: BUILD_ID,
            builtAt: new Date().toISOString(),
          },
          null,
          2
        ),
      });
    },
  };
}

export default defineConfig(({ command }) => ({
  base: './',
  plugins: [react(), versionFile()],
  define: {
    __APP_BUILD_ID__: JSON.stringify(command === 'build' ? BUILD_ID : 'dev'),
  },
  server: {
    port: 3010,
    open: false,
    host: '0.0.0.0',
  },
}));
