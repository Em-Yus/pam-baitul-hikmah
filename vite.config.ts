import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['logo.svg', 'pwa-icon.svg'],
      manifest: {
        name: 'PAM Air Satelit Musholla Baitul Hikmah',
        short_name: 'Air Satelit BH',
        description:
          'Aplikasi pencatatan meteran air, tagihan, pembayaran offline-first, dan struk thermal 58mm Musholla Baitul Hikmah Sukaseneng - Compreng - Subang.',
        theme_color: '#10b981',
        background_color: '#f7fdf9',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: '/',
        lang: 'id',
        icons: [
          {
            src: 'pwa-icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/\.netlify\//, /^\/ota\//],
      },
    }),
  ],
  build: {
    target: 'esnext',
  },
});
