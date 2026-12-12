import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const activePortFile = path.resolve(__dirname, '../backend/.active_port');

function getBackendTarget() {
  try {
    if (fs.existsSync(activePortFile)) {
      const port = parseInt(fs.readFileSync(activePortFile, 'utf8').trim(), 10);
      if (port > 0 && port < 65536) {
        return `http://localhost:${port}`;
      }
    }
  } catch (_) {}
  return 'http://localhost:5000';
}

function attachDynamicTarget(proxy, options) {
  options.target = getBackendTarget();
  fs.watchFile(activePortFile, { interval: 1000 }, () => {
    options.target = getBackendTarget();
  });
}

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: getBackendTarget(),
        changeOrigin: true,
        configure: attachDynamicTarget
      },
      '/socket.io': {
        target: getBackendTarget(),
        ws: true,
        changeOrigin: true,
        configure: attachDynamicTarget
      }
    }
  }
});
