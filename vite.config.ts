import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

function copyClassicJs(): Plugin {
  return {
    name: 'copy-classic-js',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url && /^\/(js|css|seasonal)\//.test(req.url)) {
          const origSetHeader = res.setHeader.bind(res);
          res.setHeader = (name: string, value: number | string | readonly string[]) => {
            if (String(name).toLowerCase() === 'cache-control') {
              return origSetHeader('Cache-Control', 'no-store');
            }
            return origSetHeader(name, value);
          };
          origSetHeader('Cache-Control', 'no-store');
        }
        next();
      });
    },
    closeBundle() {
      for (const dir of ['js', 'images', 'seasonal', 'icons']) {
        const srcDir = path.resolve(__dirname, dir);
        const outDir = path.resolve(__dirname, 'dist', dir);
        if (fs.existsSync(srcDir)) {
          fs.cpSync(srcDir, outDir, { recursive: true });
        }
      }
      for (const file of ['manifest.webmanifest', 'sw.js']) {
        const srcFile = path.resolve(__dirname, file);
        const outFile = path.resolve(__dirname, 'dist', file);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, outFile);
        }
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
