import { defineConfig } from 'vite';

// Static site: the built bundle reads the committed JSON snapshot in public/data.
// base '/' keeps asset and data paths absolute so path-style deep links
// (/r/{업종}/{지역}) and hash routes both load the same files.
export default defineConfig({
  base: '/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
