import { defineConfig } from 'vite';

// Static site: the built bundle reads the committed JSON snapshot in public/data.
// base './' keeps asset paths relative so the same build works at a domain root
// (Vercel) or under a sub-path (GitHub Pages).
export default defineConfig({
  base: './',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
