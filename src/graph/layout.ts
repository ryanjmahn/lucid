import forceAtlas2, { type ForceAtlas2Settings, type ForceAtlas2SynchronousLayoutParameters } from 'graphology-layout-forceatlas2'
import type { LucidMap } from '../data/schema.ts'
import { toGraph } from './toGraph.ts'

type Graph = ReturnType<typeof toGraph>
// The package is CommonJS typed as ESM: Node sees only its default export, and the scripts' nodenext
// config mistypes that. At runtime the default is this function (with inferSettings on it) in Vite and Node.
const fa2 = forceAtlas2 as unknown as {
  (g: Graph, p: ForceAtlas2SynchronousLayoutParameters): Record<string, { x: number; y: number }>
  inferSettings(g: Graph): ForceAtlas2Settings
}

/** Shared by the build-time layout and the live worker, so both look alike. */
export const layoutSettings = (graph: Graph) => ({
  ...fa2.inferSettings(graph),
  // Tried linLogMode and outboundAttractionDistribution: on our maps both scattered linked papers more, not less.
  barnesHutOptimize: graph.order > 300,
})

/** Lay out a map once, at build time, and store positions on the nodes. */
export function layoutMap(map: LucidMap, iterations = 600): LucidMap {
  const graph = toGraph(map)
  const pos = fa2(graph, { iterations, settings: layoutSettings(graph) })
  // Papers with no links in the map (often brand-new seeds) get pushed away forever, which squashes the
  // view. Park them on a ring just outside the rest: visible, but not placed among papers they don't touch.
  const linked = graph.filterNodes((n) => graph.degree(n) > 0)
  const lonely = graph.filterNodes((n) => graph.degree(n) === 0)
  if (linked.length && lonely.length) {
    const cx = linked.reduce((s, n) => s + pos[n].x, 0) / linked.length
    const cy = linked.reduce((s, n) => s + pos[n].y, 0) / linked.length
    const r = 1.1 * Math.max(...linked.map((n) => Math.hypot(pos[n].x - cx, pos[n].y - cy)))
    lonely.forEach((n, i) => {
      const a = (2 * Math.PI * i) / lonely.length
      pos[n] = { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
    })
  }
  const round = (v: number) => Math.round(v * 10) / 10 // keeps files small; 0.1 units is far below a pixel
  return { ...map, nodes: map.nodes.map((n) => ({ ...n, px: round(pos[n.id].x), py: round(pos[n.id].y) })) }
}
