import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';

// Standalone mobile-only Vite bundle for native Capacitor iOS (App Store) & Android (Google Play) packaging
export default defineConfig(() => {
  const outDir = path.resolve(import.meta.dirname, 'dist-mobile');
  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'capacitor-index-entry',
        closeBundle() {
          const customerHtml = path.join(outDir, 'customer.html');
          const indexHtml = path.join(outDir, 'index.html');
          if (fs.existsSync(customerHtml)) {
            fs.renameSync(customerHtml, indexHtml);
          }
        },
      },
    ],
    build: {
      outDir: 'dist-mobile',
      emptyOutDir: true,
      rollupOptions: {
        input: path.resolve(import.meta.dirname, 'customer.html'),
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
  };
});
