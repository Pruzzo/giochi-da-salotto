// Il prototipo si costruisce dentro il gioco, così l'app Android lo porta con sé
// e il server Node lo serve come ogni altro file: /games/cronoscalata/babylon/...
import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const BASE = '/games/cronoscalata/babylon/';
const NODE = process.env.NODE_URL ?? 'http://localhost:3000';

export default defineConfig({
  base: BASE,
  build: {
    outDir: resolve(__dirname, '../games/cronoscalata/public/babylon'),
    emptyOutDir: true,
    target: 'es2020',
    assetsInlineLimit: 0, // HavokPhysics.wasm resta un file a sé
    chunkSizeWarningLimit: 3000,
    rolldownOptions: {
      input: {
        index: resolve(__dirname, 'index.html'),
        havok: resolve(__dirname, 'havok.html'),
        // il client del gioco lo importa per nome: niente hash nel file d'ingresso
        stage: resolve(__dirname, 'src/stage.ts'),
      },
      preserveEntrySignatures: 'exports-only',
      output: {
        entryFileNames: (chunk) => (chunk.name === 'stage' ? 'stage.js' : 'assets/[name]-[hash].js'),
      },
    },
  },
  server: {
    // in sviluppo le strade e il server di gioco vengono dal server Node
    proxy: {
      '/games/cronoscalata/tracciati': NODE,
      '/socket.io': { target: NODE, ws: true },
    },
  },
});
