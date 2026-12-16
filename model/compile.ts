import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { build, defaults, migrateConfig } from '../src/architecture.ts'
mkdirSync('artifacts', { recursive: true })
const project = process.argv[2] && JSON.parse(readFileSync(process.argv[2], 'utf8'))
const data = build(
  project?.config
    ? migrateConfig({ ...defaults, ...project.config }, project.planRevision)
    : { ...defaults, ...project },
  project?.doorWidths,
  project?.mirrored ?? true,
)
writeFileSync('artifacts/shell.json', JSON.stringify(data))
console.log(data.rooms.length, 'zones,', data.parts.length, 'parts')
