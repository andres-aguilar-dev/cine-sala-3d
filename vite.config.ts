import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Rutas relativas: funciona en GitHub Pages (/cine-sala-3d/) y en local.
  base: './',
  plugins: [react()],
})
