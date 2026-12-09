import { createClient, toLookupId, type Work } from './openalex.ts'
import { SCHEMA_VERSION, type LucidMap, type MapNode } from './schema.ts'

/**
 * How much a paper belongs to this field rather than to all of science, 0..1. Papers everyone cites
 * (Adam, ResNet) link to everything and would crowd out the field's own work. If its links inside
 * the map (citing or cited) are fewer than `share` of its global citations, its weight shrinks in
 * proportion. Papers that cite into the field, or that the field cites heavily, get 1.
 */
export const fieldWeight = (linksHere: number, citations: number, share = 0.03) =>
  Math.min(1, (linksHere + 1) / (citations * share + 1))

export type Client = Pick<ReturnType<typeof createClient>, 'getWork' | 'getWorks' | 'citing' | 'search'>

export interface BuildOptions {
  id?: string // map id; defaults to a slug of the query
  title?: string // defaults to the seed paper's title, or the topic query
  maxNodes?: number // trim to this many papers (default 500)
  citingPerSeed?: number // most-cited citing papers to pull per seed (default 200)
  topicSeeds?: number // top search results used as seeds for a topic (default 10)
  onProgress?: (message: string) => void
}

/**
 * Build a map from a seed paper or topic. See docs/how-it-works.md for the method:
 * 1. seeds: the paper, or the top search results for a topic
 * 2. expand: papers the seeds cite, and the most-cited papers citing them
 * 3. co-cited: papers that many of those cite but that are not in the map yet
 * 4. merge duplicate records, rank by links inside the map (field-wide staples count less), trim to maxNodes
 */
export async function buildMap(
  client: Client,
  seed: LucidMap['meta']['seed'],
  opts: BuildOptions = {},
): Promise<LucidMap> {
  const { maxNodes = 500, citingPerSeed = 200, topicSeeds = 10, onProgress = () => {} } = opts
  const pool = new Map<string, Work>()
  const add = (works: Work[]) => works.forEach((w) => pool.set(w.id, w))

  onProgress('Finding seed papers')
  let seeds: Work[]
  if (seed.kind === 'topic') seeds = await client.search(seed.q, topicSeeds)
  else if (seed.kind === 'works') seeds = await Promise.all(seed.q.map((q) => client.getWork(toLookupId(q) ?? q)))
  else {
    const id = toLookupId(seed.q) ?? (await client.search(seed.q, 1))[0]?.id
    seeds = id ? [await client.getWork(id)] : []
  }
  if (seeds.length === 0) throw new Error(`No papers found for "${seed.q}"`)
  add(seeds)

  for (const [i, s] of seeds.entries()) {
    onProgress(`Fetching references and citations (${i + 1} of ${seeds.length})`)
    add(await client.getWorks(s.refs))
    add(await client.citing(s.id, citingPerSeed))
  }

  // Papers cited by 2+ papers in the pool are likely foundations of the field.
  const coCited = new Map<string, number>()
  for (const w of pool.values())
    for (const r of w.refs) if (!pool.has(r)) coCited.set(r, (coCited.get(r) ?? 0) + 1)
  const extra = [...coCited].filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]).slice(0, maxNodes)
  if (extra.length) {
    onProgress(`Fetching ${extra.length} frequently cited papers`)
    add(await client.getWorks(extra.map(([id]) => id)))
  }

  onProgress('Ranking and trimming')
  const alias = findDuplicates([...pool.values()])
  const canon = (id: string) => alias.get(id) ?? id
  const works = [...pool.values()].filter((w) => !alias.has(w.id))
  const ids = new Set(works.map((w) => w.id))

  const edgeKeys = new Set<string>()
  for (const w of works)
    for (const r of w.refs) if (ids.has(canon(r)) && canon(r) !== w.id) edgeKeys.add(`${w.id}>${canon(r)}`)
  // Refs of merged duplicates count for the record they were merged into.
  for (const [dup, into] of alias)
    for (const r of pool.get(dup)!.refs) if (ids.has(canon(r)) && canon(r) !== into) edgeKeys.add(`${into}>${canon(r)}`)

  const degree = new Map<string, number>()
  for (const k of edgeKeys) for (const id of k.split('>')) degree.set(id, (degree.get(id) ?? 0) + 1)
  const score = (w: Work) => degree.get(w.id)! * fieldWeight(degree.get(w.id)!, w.citations)

  const seedIds = new Set(seeds.map((s) => canon(s.id)))
  const ranked = works
    .filter((w) => !seedIds.has(w.id) && degree.has(w.id))
    .sort((a, b) => score(b) - score(a) || b.citations - a.citations)
  const kept = new Set([...seedIds, ...ranked.slice(0, Math.max(0, maxNodes - seedIds.size)).map((w) => w.id)])

  const edges = [...edgeKeys]
    .map((k) => k.split('>'))
    .filter(([s, t]) => kept.has(s) && kept.has(t))
    .map(([s, t]) => ({ s, t }))
  // Drop papers whose only links were trimmed away; seeds always stay.
  const linked = new Set(edges.flatMap((e) => [e.s, e.t]))
  const nodes = works.filter((w) => kept.has(w.id) && (linked.has(w.id) || seedIds.has(w.id))).map(toNode)

  return {
    v: SCHEMA_VERSION,
    meta: {
      id: opts.id ?? slug(seed.kind === 'works' ? seeds[0].title : seed.q),
      title: opts.title ?? (seed.kind === 'topic' ? seed.q : seeds[0].title),
      seed,
      seeds: [...seedIds],
      built: new Date().toISOString(),
      source: 'openalex',
    },
    nodes,
    edges,
    clusters: [],
  }
}

/**
 * OpenAlex sometimes holds one paper twice (e.g. preprint and published version).
 * Records with the same long normalized title are merged into the most-cited one.
 * Returns duplicate id -> kept id.
 */
export function findDuplicates(works: Work[]): Map<string, string> {
  const byTitle = new Map<string, Work[]>()
  for (const w of works) {
    const key = w.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    // shortcut: short titles ("Introduction", "Editorial") collide too often to merge; misses short-title duplicates.
    if (key.length < 30) continue
    byTitle.set(key, [...(byTitle.get(key) ?? []), w])
  }
  const alias = new Map<string, string>()
  for (const group of byTitle.values()) {
    if (group.length < 2) continue
    const [keep, ...dups] = group.sort((a, b) => b.citations - a.citations)
    for (const d of dups) alias.set(d.id, keep.id)
  }
  return alias
}

function toNode(w: Work): MapNode {
  return { id: w.id, t: w.title, a: w.authors, y: w.year, ve: w.venue, c: w.citations, doi: w.doi, oa: w.oa }
}

const slug = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'map'
