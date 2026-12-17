import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js'
import type { Object3D } from 'three'
import { writeFileSync } from 'node:fs'
// GLTFExporter uses the browser FileReader API even for texture-free binary GLBs.
if (!globalThis.FileReader)
  Object.assign(globalThis, {
    FileReader: class {
      result?: ArrayBuffer
      onloadend?: () => void
      async readAsArrayBuffer(b: Blob) {
        this.result = await b.arrayBuffer()
        this.onloadend?.()
      }
    },
  })
export async function exportGLB(root: Object3D, path: string) {
  const glb = await new GLTFExporter().parseAsync(root, { binary: true })
  if (!(glb instanceof ArrayBuffer)) throw Error('GLB export failed')
  writeFileSync(path, new Uint8Array(glb))
}
