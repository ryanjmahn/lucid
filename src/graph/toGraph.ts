import { DirectedGraph } from 'graphology'
import type { LucidMap } from '../data/schema.ts'

export const SEED_COLOR = '#e8590c'
export const NODE_COLOR = '#4c6ef5'
export const EDGE_COLOR = 'rgba(140, 140, 160, 0.12)'

/** Turn a map file into a graphology graph Sigma can draw. Edge direction: citing -> cited. */
export function toGraph(map: LucidMap): DirectedGraph {
  const graph = new DirectedGraph()
  const seeds = new Set(map.meta.seeds)
  for (const n of map.nodes) {
    graph.addNode(n.id, {
      label: n.t.length > 60 ? `${n.t.slice(0, 57)}...` : n.t,
      // Log scale: citation counts span 0 to 100k+, so linear sizes would be useless.
      size: 2 + 2 * Math.log10(n.c + 1),
      color: seeds.has(n.id) ? SEED_COLOR : NODE_COLOR,
      // Saved layout if the map has one; otherwise random, and the live layout untangles it.
      x: n.px ?? Math.random(),
      y: n.py ?? Math.random(),
    })
  }
  // Faint by default: thousands of edges drawn opaque become a solid wall.
  for (const e of map.edges) graph.mergeEdge(e.s, e.t, { color: EDGE_COLOR, size: 0.5 })
  return graph
}
