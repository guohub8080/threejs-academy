import path from 'path'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // 相对路径：同一份构建产物可部署到任意子路径（GitHub Pages）或根域名（CF/Vercel/Netlify）
  base: './',
  plugins: [tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'src'),
      '@shared': path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'shared'),
    },
  },
})
