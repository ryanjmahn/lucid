import { z } from 'zod'

// Map file format. Documented in docs/map-schema.md: keep the two in step.
// Keys are short on purpose: a map can hold thousands of nodes and edges.

export const SCHEMA_VERSION = 1

const Node = z.object({
  id: z.string().min(1), // OpenAlex work id, e.g. "W2741809807"
  t: z.string(), // title
  a: z.array(z.string()), // authors, first few only
  y: z.number().int().nullable(), // publication year, null if unknown
  ve: z.string().optional(), // venue
  c: z.number().int().nonnegative(), // global citation count (from OpenAlex)
  doi: z.string().optional(), // bare DOI, e.g. "10.48550/arXiv.1706.03762"
  oa: z.url().optional(), // open-access PDF or landing page
  ab: z.string().optional(), // abstract
  cl: z.number().int().optional(), // cluster id (milestone 7)
  pr: z.number().optional(), // in-map influence (PageRank), 0..1 with 1 = most influential
  ro: z.enum(['f', 'b', 'r']).optional(), // key-paper role: foundational, bridge, recent and rising
  px: z.number().optional(), // layout position, computed at build time
  py: z.number().optional(),
})

const Edge = z.object({
  s: z.string(), // citing work
  t: z.string(), // cited work
})

const Cluster = z.object({
  id: z.number().int(),
  l: z.string(), // label
  sm: z.string().optional(), // summary (AI-generated, v1)
})

const MapId = z.string().regex(/^[a-z0-9-]+$/) // also the file name: public/maps/<id>.json
export const Seed = z.union([
  z.object({ kind: z.enum(['work', 'topic']), q: z.string().min(1) }),
  // Hand-picked papers (OpenAlex ids, DOIs or arXiv ids): sharper than a topic search for a field you know.
  z.object({ kind: z.literal('works'), q: z.array(z.string().min(1)).min(1) }),
])

export const MapSchema = z
  .object({
    v: z.literal(SCHEMA_VERSION),
    meta: z.object({
      id: MapId,
      title: z.string(),
      seed: Seed,
      seeds: z.array(z.string()).optional(), // node ids the map was grown from
      built: z.iso.datetime(),
      source: z.enum(['openalex', 'sample']),
    }),
    nodes: z.array(Node),
    edges: z.array(Edge),
    clusters: z.array(Cluster),
  })
  .superRefine((m, ctx) => {
    const ids = new Set<string>()
    for (const n of m.nodes) {
      if (ids.has(n.id)) ctx.addIssue({ code: 'custom', message: `duplicate node id ${n.id}` })
      ids.add(n.id)
    }
    for (const e of m.edges) {
      if (!ids.has(e.s) || !ids.has(e.t))
        ctx.addIssue({ code: 'custom', message: `edge ${e.s} -> ${e.t} points to a missing node` })
    }
    const clusterIds = new Set(m.clusters.map((c) => c.id))
    for (const n of m.nodes) {
      if (n.cl !== undefined && !clusterIds.has(n.cl))
        ctx.addIssue({ code: 'custom', message: `node ${n.id} has unknown cluster ${n.cl}` })
    }
  })

export type LucidMap = z.infer<typeof MapSchema>
export type MapNode = LucidMap['nodes'][number]
export type MapEdge = LucidMap['edges'][number]

/** Validate untrusted JSON (a fetched or imported file). Throws with readable messages. */
export function parseMap(json: unknown): LucidMap {
  const r = MapSchema.safeParse(json)
  if (!r.success) throw new Error(`Invalid map file:\n${z.prettifyError(r.error)}`)
  return r.data
}

/** public/maps/index.json: the list of prebuilt maps, for the gallery. */
export const MapIndexSchema = z.array(
  z.object({
    id: MapId,
    title: z.string(),
    built: z.iso.datetime(),
    n: z.number().int(), // papers
    e: z.number().int(), // citations
    g: z.string().optional(), // gallery group, e.g. "World models"
  }),
)
export type MapIndex = z.infer<typeof MapIndexSchema>

/** maps.config.json: which prebuilt maps the build-maps Action generates. */
export const MapsConfigSchema = z.array(
  z.object({
    id: MapId,
    title: z.string(),
    seed: Seed,
    maxNodes: z.number().int().positive().optional(),
    group: z.string().optional(), // gallery group: maps sharing one are listed together, first group first
  }),
)
