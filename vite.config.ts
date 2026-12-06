import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

// Four pages, one per kind of window the backend opens (app.win.open by file
// name): the app, the popover, the invoice and the hidden PDF window. In dev
// tinyjs loads them from this server; builds ship dist-web/.
const page = (name: string) => fileURLToPath(new URL(`src/frontend/${name}.html`, import.meta.url))

export default defineConfig({
  root: 'src/frontend',
  plugins: [vue()],
  resolve: { alias: { '@shared': fileURLToPath(new URL('src/shared', import.meta.url)) } },
  build: {
    outDir: '../../dist-web',
    emptyOutDir: true,
    rolldownOptions: {
      input: { app: page('app'), popover: page('popover'), invoice: page('invoice'), 'invoice-pdf': page('invoice-pdf') },
      output: {
        codeSplitting: {
          groups: [
            { name: 'codemirror', test: /node_modules[\\/](@codemirror|@lezer|crelt|style-mod|w3c-keyname)[\\/]/, priority: 3 },
            { name: 'vue', test: /node_modules[\\/](@vue|vue)[\\/]/, priority: 2 },
          ],
        },
      },
    },
  },
})
