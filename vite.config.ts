import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import os from 'node:os';
import path from 'node:path';

// Dropbox 안에서 돌리므로 Vite 캐시는 임시 폴더에 둔다 (동기화 중 파일 잠금으로 멈추지 않게)
export default defineConfig({
  plugins: [react()],
  base: './',
  cacheDir: path.join(os.tmpdir(), 'universal-filter-vite'),
});
