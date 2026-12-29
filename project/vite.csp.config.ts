import { readFileSync } from 'node:fs';
import { defineConfig, mergeConfig } from 'vite';
import base from './vite.config';

// Serves the production build the way Vercel does: the headers from vercel.json and /api on the same origin.
const { routes } = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8'));
const headers = routes.find((r: { src?: string; continue?: boolean }) => r.src === '/(.*)' && r.continue).headers;

export default mergeConfig(base, defineConfig({ preview: { headers, proxy: { '/api': 'http://localhost:8002' } } }));
