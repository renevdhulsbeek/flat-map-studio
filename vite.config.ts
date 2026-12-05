import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { workspaceServer } from './server/workspace';

export default defineConfig({
  plugins: [react(), workspaceServer()],
  server: { port: 5180 },
});
