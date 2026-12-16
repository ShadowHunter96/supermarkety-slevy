import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  // Relative asset paths let the build run under the GitHub Pages sub-path /supermarkety-slevy/.
  base: './',
  plugins: [react()],
})
