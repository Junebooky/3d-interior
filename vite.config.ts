import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { tourRenderBridge } from './model/render-bridge.ts'
export default defineConfig({
  resolve: { dedupe: ['three'] },
  plugins: [
    viteSingleFile(),
    tourRenderBridge(),
    {
      name: 'license-notices',
      transformIndexHtml(html) {
        const notices = ['react', 'react-dom', 'scheduler', 'three', 'lucide-react', 'idb-keyval', '@photo-sphere-viewer/core']
          .map((pkg) => {
            const file = pkg === 'idb-keyval' ? 'LICENCE' : 'LICENSE'
            return pkg + '\n' + readFileSync('node_modules/' + pkg + '/' + file, 'utf8')
          })
          .join('\n')
          .replaceAll('--', '—')
        return html.replace('</body>', '<!-- Third-party notices\n' + notices + '-->\n</body>')
      },
    },
  ],
  build: { target: 'es2022', chunkSizeWarningLimit: 1600 },
})
