// Build the prebuilt maps listed in maps.config.json into public/maps/.
//   npm run build-maps              (all maps)
//   npm run build-maps -- world-models   (one map; the others stay as they are)
// Runs weekly in GitHub Actions (.github/workflows/build-maps.yml) with the
// OPENALEX_API_KEY secret. Locally it reads the key from .env.
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { buildMap } from '../src/data/buildMap.ts'
import { analyzeMap } from '../src/graph/analyze.ts'
import { layoutMap } from '../src/graph/layout.ts'
import { createClient } from '../src/data/openalex.ts'
import { MapIndexSchema, MapsConfigSchema, parseMap, type MapIndex } from '../src/data/schema.ts'

const OUT = 'public/maps'
const apiKey = process.env.OPENALEX_API_KEY
if (process.env.CI && !apiKey) throw new Error('OPENALEX_API_KEY secret is not set for this workflow')

const config = MapsConfigSchema.parse(JSON.parse(await readFile('maps.config.json', 'utf8')))
const only = process.argv[2]
const todo = only ? config.filter((m) => m.id === only) : config
if (only && todo.length === 0) throw new Error(`No map "${only}" in maps.config.json`)

// Keep entries for maps not rebuilt this run.
const indexPath = `${OUT}/index.json`
const old: MapIndex = existsSync(indexPath) ? MapIndexSchema.parse(JSON.parse(await readFile(indexPath, 'utf8'))) : []
const index = new Map(old.map((e) => [e.id, e]))

const client = createClient({ apiKey }) // one client, so maps share its cache
const failed: string[] = []
for (const entry of todo) {
  console.log(`\n${entry.id}`)
  try {
    const map = layoutMap(analyzeMap(parseMap(
      await buildMap(client, entry.seed, {
        id: entry.id,
        title: entry.title,
        maxNodes: entry.maxNodes,
        onProgress: (m) => console.log(`  ${m}`),
      }),
    )))
    await writeFile(`${OUT}/${entry.id}.json`, JSON.stringify(map))
    index.set(entry.id, { id: entry.id, title: entry.title, built: map.meta.built, n: map.nodes.length, e: map.edges.length, g: entry.group })
    console.log(`  ${map.nodes.length} papers, ${map.edges.length} citations`)
  } catch (e) {
    // Keep going: one bad map should not block the others.
    console.error(`  FAILED: ${(e as Error).message}`)
    failed.push(entry.id)
  }
}

// List maps in config order; maps removed from the config drop out of the gallery.
const list = config.flatMap((m) => {
  const e = index.get(m.id)
  return e ? [{ ...e, g: m.group }] : []
})
await writeFile(indexPath, JSON.stringify(list, null, 2) + '\n')

const { requests, costUsd, remainingUsd } = client.usage
console.log(`\n${requests} requests, cost $${costUsd.toFixed(4)}, $${remainingUsd ?? '?'} left today`)
if (failed.length) {
  console.error(`Failed: ${failed.join(', ')}`)
  process.exitCode = 1
}
