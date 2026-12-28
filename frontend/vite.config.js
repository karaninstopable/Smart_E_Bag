import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  // basicSsl: self-signed HTTPS so phone browsers allow camera access (QR scanner)
  plugins: [react(), basicSsl()],
  server: {
    port: 5173,
    strictPort: true, // fail loudly instead of silently moving to 5174
    host: true, // listen on the LAN so a phone on the same Wi-Fi can open the app
    proxy: {
      // Forwards /api calls to the backend during local development so the
      // frontend can use relative paths instead of hardcoding localhost:5000.
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
      // Live cart / pairing events (Socket.io websocket)
      '/socket.io': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
});
