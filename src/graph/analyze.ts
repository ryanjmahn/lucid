import louvainImport from 'graphology-communities-louvain'
import pagerankImport from 'graphology-metrics/centrality/pagerank.js'
import { fieldWeight } from '../data/buildMap.ts'
import type { LucidMap, MapNode } from '../data/schema.ts'
import { toGraph } from './toGraph.ts'

type Graph = ReturnType<typeof toGraph>
// CommonJS packages typed as ESM: the scripts' nodenext config mistypes their default imports.
// At runtime the default is the function in both Vite and Node.
const louvain = louvainImport as unknown as (
  g: Graph,
  o: { rng: () => number },
) => Record<string, number>
const pagerank = pagerankImport as unknown as (g: Graph, o: { getEdgeWeight: null }) => Record<string, number>

/** Cluster id for papers outside the named groups. */
export const OTHER = -1
export const MAX_CLUSTERS = 8 // one per categorical color; smaller groups fold into "Other"
const MIN_CLUSTER_SHARE = 0.02 // below 2% of the map a group is noise, not a subfield
const ROLE_SHARE = 0.03 // top 3% of the map get the foundational / bridge / rising tags

/**
 * Find groups of related papers (Louvain communities), label them by their most distinctive
 * title words, score influence inside the map (PageRank) and tag key papers by role.
 */
export function analyzeMap(map: LucidMap): LucidMap {
  const graph = toGraph(map)
  const n = map.nodes.length
  // Seeded so rebuilding the same map gives the same groups.
  const community = louvain(graph, { rng: mulberry32(1) })

  // Biggest groups first, so they get the first (most distinct) colors.
  const members = new Map<number, string[]>()
  for (const [id, c] of Object.entries(community)) members.set(c, [...(members.get(c) ?? []), id])
  const big = [...members.values()]
    .filter((m) => m.length >= Math.max(2, n * MIN_CLUSTER_SHARE))
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_CLUSTERS)
  const cl = new Map<string, number>()
  big.forEach((m, i) => m.forEach((id) => cl.set(id, i)))
  const other = OTHER // papers outside the big groups share this id
  const clusterOf = (id: string) => cl.get(id) ?? other

  const byId = new Map(map.nodes.map((nd) => [nd.id, nd]))
  const labels = labelClusters(
    big.map((m) => m.map((id) => byId.get(id)!.t)),
    map.nodes.map((nd) => nd.t),
  )
  const clusters = big.map((_, i) => ({ id: i, l: labels[i] }))
  if (map.nodes.some((nd) => !cl.has(nd.id))) clusters.push({ id: other, l: 'Other' })

  // Edges point citing -> cited, so PageRank flows credit to papers the map builds on.
  const rank = pagerank(graph, { getEdgeWeight: null })
  // Same discount as the build's trim: being cited by this map matters, being cited by all of science doesn't.
  const raw = Object.fromEntries(map.nodes.map((nd) => [nd.id, rank[nd.id] * fieldWeight(graph.degree(nd.id), nd.c)]))
  const maxPr = Math.max(...Object.values(raw))
  const pr = (id: string) => Math.round((raw[id] / maxPr) * 1000) / 1000 // 0..1, 1 = most influential

  const roles = assignRoles(map.nodes, graph, clusterOf, pr)
  return {
    ...map,
    nodes: map.nodes.map((nd) => ({ ...nd, cl: clusterOf(nd.id), pr: pr(nd.id), ro: roles.get(nd.id) })),
    clusters,
  }
}

function assignRoles(nodes: MapNode[], graph: Graph, clusterOf: (id: string) => number, pr: (id: string) => number) {
  const k = Math.max(1, Math.round(nodes.length * ROLE_SHARE))
  const top = (score: (nd: MapNode) => number) =>
    nodes
      .map((nd) => [nd.id, score(nd)] as const)
      .filter(([, s]) => s > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, k)
      .map(([id]) => id)

  // Bridge: many links, spread evenly over several groups (participation coefficient).
  const spread = (nd: MapNode) => {
    const nb = graph.neighbors(nd.id)
    if (nb.length < 10) return 0
    const per = new Map<number, number>()
    for (const x of nb) per.set(clusterOf(x), (per.get(clusterOf(x)) ?? 0) + 1)
    return 1 - [...per.values()].reduce((s, c) => s + (c / nb.length) ** 2, 0)
  }
  // Rising: from the last 3 years, cited by the map fastest per year since publication.
  const lastYear = Math.max(...nodes.map((nd) => nd.y ?? 0))
  const rising = (nd: MapNode) =>
    nd.y && nd.y >= lastYear - 2 ? graph.inDegree(nd.id) / (lastYear - nd.y + 1) : 0

  const roles = new Map<string, 'f' | 'b' | 'r'>()
  // One role per paper; earlier roles win.
  for (const [role, ids] of [['f', top((nd) => pr(nd.id))], ['b', top(spread)], ['r', top(rising)]] as const)
    for (const id of ids) if (!roles.has(id)) roles.set(id, role)
  return roles
}

const STOP = new Set(
  `a an the of for and in on with to from by at as is are be its their our we via using use based toward towards
  into through over under between without or not can do does how what why when which new novel study studies approach
  approaches method methods analysis case review results effect effects role first large high low two one non
  improving improved improves learning model models data`.split(/\s+/),
)
// "learning", "model" and "data" are in almost every title of these fields, so they never set a group apart.

/**
 * Label each group by its two most distinctive title terms (unigrams and bigrams): terms common in
 * the group and rare in the rest of the map. Words the whole map shares (its own topic) score ~0.
 * Groups are labeled biggest first, and no two labels share a word.
 */
export function labelClusters(groups: string[][], allTitles: string[]): string[] {
  const all = docFreq(allTitles)
  const used = new Set<string>()
  return groups.map((titles) => {
    const mine = docFreq(titles)
    const rest = allTitles.length - titles.length
    const ranked = [...mine]
      .filter(([, c]) => c >= 2)
      .map(([term, c]) => {
        const pIn = c / titles.length
        const pOut = (all.get(term)! - c + 1) / (rest + 2) // +1/+2 smoothing: unseen outside is "rare", not impossible
        // Bigrams get a small boost: "crispr screens" says more than "screens".
        return [term, pIn * Math.log(pIn / pOut) * (term.includes(' ') ? 1.5 : 1)] as const
      })
      .filter(([, score]) => score > 0)
      .sort((a, b) => b[1] - a[1])

    const picked: string[] = []
    for (const [term] of ranked) {
      const words = term.split(' ')
      if (words.some((w) => used.has(w))) continue
      picked.push(term)
      words.forEach((w) => used.add(w))
      if (picked.length === 2) break
    }
    if (!picked.length) return 'Unlabeled group'
    const label = picked.map((term) => originalCase(term, titles)).join(', ')
    return label[0].toUpperCase() + label.slice(1)
  })
}

/** "kras g12c" -> "KRAS G12C": the term as it is written in the most titles. */
function originalCase(term: string, titles: string[]) {
  const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(' ', '[^a-z0-9]+'), 'gi')
  const seen = new Map<string, number>()
  for (const t of titles) for (const m of t.match(re) ?? []) seen.set(m, (seen.get(m) ?? 0) + 1)
  return [...seen].sort((a, b) => b[1] - a[1])[0]?.[0] ?? term
}

function docFreq(titles: string[]) {
  const df = new Map<string, number>()
  for (const t of titles) for (const term of titleTerms(t)) df.set(term, (df.get(term) ?? 0) + 1)
  return df
}

function titleTerms(title: string) {
  const words = title.toLowerCase().match(/[a-z0-9][a-z0-9-]*[a-z0-9]|[a-z]/g) ?? []
  const keep = words.map((w) => (STOP.has(w) || w.length < 3 || /^\d+$/.test(w) ? null : w))
  const out = new Set<string>()
  keep.forEach((w, i) => {
    if (!w) return
    out.add(w)
    if (keep[i + 1]) out.add(`${w} ${keep[i + 1]}`)
  })
  return out
}

/** Tiny seeded random generator, so Louvain gives the same answer on every build. */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
