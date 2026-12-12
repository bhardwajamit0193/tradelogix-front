import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import vercel from '@astrojs/vercel/serverless';
import node from '@astrojs/node';

const isVercel = process.env.VERCEL === '1' || process.env.VERCEL === 'true' || process.env.VERCEL_ENV !== undefined;

// https://astro.build/config
export default defineConfig({
  output: 'server',
  adapter: isVercel
    ? vercel({
        webAnalytics: {
          enabled: true,
        },
      })
    : node({
        mode: 'standalone',
      }),
  integrations: [
    react(),
    tailwind({
      applyBaseStyles: false,
    }),
  ],
  image: {
    domains: ['localhost', '127.0.0.1', 'peachpuff-turkey-402264.hostingersite.com', 'tradelogix.in'],
    remotePatterns: [
      { protocol: 'http', hostname: 'localhost' },
      { protocol: 'http', hostname: '127.0.0.1' },
      { protocol: 'https', hostname: '**.hostingersite.com' },
      { protocol: 'https', hostname: '**.tradelogix.in' },
      { protocol: 'https', hostname: 'tradelogix.in' },
    ],
  },
  vite: {
    optimizeDeps: {
      include: [
        'react-country-state-city',
        'lucide-react',
        '@nanostores/react',
        '@uppy/core',
        '@uppy/react/dashboard',
        '@uppy/xhr-upload',
      ],
    },
  },
});
