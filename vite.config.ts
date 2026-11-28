/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: '/Ruler-simulator/',
  plugins: [react()],
  // 出来事・王朝データ（JSON）を丸ごと同梱する静的サイトなので、500kB の既定値では警告が出る
  build: { chunkSizeWarningLimit: 1000 },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    environment: 'node',
  },
});
