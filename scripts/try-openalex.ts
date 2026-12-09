// Build a map against the real API and print a summary:
//   npm run try -- "attention is all you need"      (paper by title)
//   npm run try -- 1706.03762                       (arXiv id, DOI or OpenAlex id)
//   npm run try -- --topic "world models"
// Uses OPENALEX_API_KEY from .env if set; works without a key on the small shared budget.
import { buildMap } from '../src/data/buildMap.ts'
import { createClient } from '../src/data/openalex.ts'

const args = process.argv.slice(2)
const kind = args[0] === '--topic' ? 'topic' : 'work'
const q = args.filter((a) => a !== '--topic').join(' ')
if (!q) throw new Error('Give a title, DOI, arXiv id or OpenAlex id, or --topic "query"')

const client = createClient({ apiKey: process.env.OPENALEX_API_KEY })
const map = await buildMap(client, { kind, q }, { onProgress: (m) => console.log(`  ${m}`) })

const degree = new Map<string, number>()
for (const e of map.edges) for (const id of [e.s, e.t]) degree.set(id, (degree.get(id) ?? 0) + 1)
const top = [...map.nodes].sort((a, b) => (degree.get(b.id) ?? 0) - (degree.get(a.id) ?? 0)).slice(0, 10)

console.log(`\n${map.meta.title}: ${map.nodes.length} papers, ${map.edges.length} citations`)
console.log('\nMost connected inside the map:')
for (const n of top) console.log(`  ${String(degree.get(n.id)).padStart(4)} links  ${n.y}  ${n.t}`)
console.log(`\n${client.usage.requests} requests, cost $${client.usage.costUsd.toFixed(4)}, $${client.usage.remainingUsd} left today`)
