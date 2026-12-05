import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

function copyClassicJs(): Plugin {
  return {
    name: 'copy-classic-js',
    closeBundle() {
      const srcDir = path.resolve(__dirname, 'js');
      const outDir = path.resolve(__dirname, 'dist', 'js');
      if (fs.existsSync(srcDir)) {
        fs.cpSync(srcDir, outDir, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  plugins: [copyClassicJs()],
  server: {
    port: 3000,
    host: '0.0.0.0',
  },
});
