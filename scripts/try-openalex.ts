// Try the OpenAlex client against the real API:
//   npm run try -- "attention is all you need"
//   npm run try -- 1706.03762
// Uses OPENALEX_API_KEY from .env if set; works without a key on the small shared budget.
import { createClient, toLookupId } from '../src/data/openalex.ts'

const input = process.argv.slice(2).join(' ')
if (!input) throw new Error('Give a title, DOI, arXiv id or OpenAlex id')

const client = createClient({ apiKey: process.env.OPENALEX_API_KEY })
const id = toLookupId(input) ?? (await client.search(input, 1))[0]?.id
if (!id) throw new Error(`Nothing found for "${input}"`)

const work = await client.getWork(id)
const refs = await client.getWorks(work.refs)
const citing = await client.citing(work.id, 5)

console.log(`${work.title} (${work.year}) ${work.id}, cited ${work.citations} times`)
console.log(`\nReferences found in OpenAlex: ${refs.length} of ${work.refs.length}`)
for (const r of refs.slice(0, 5)) console.log(`  ${r.year}  ${r.title}`)
console.log('\nMost-cited papers citing it:')
for (const c of citing) console.log(`  ${c.year}  ${c.title} (${c.citations})`)
console.log(`\n${client.usage.requests} requests, cost $${client.usage.costUsd.toFixed(4)}, $${client.usage.remainingUsd} left today`)
