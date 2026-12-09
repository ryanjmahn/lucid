import { DirectedGraph } from 'graphology'
import type { LucidMap } from '../data/schema.ts'
import { clusterColor } from './colors.ts'

export const EDGE_COLOR = 'rgba(140, 140, 160, 0.12)'

/** Turn a map file into a graphology graph Sigma can draw. Edge direction: citing -> cited. */
export function toGraph(map: LucidMap, dark = false): DirectedGraph {
  const graph = new DirectedGraph()
  for (const n of map.nodes) {
    graph.addNode(n.id, {
      label: n.t.length > 60 ? `${n.t.slice(0, 57)}...` : n.t,
      // Size by influence inside this map when known; otherwise by global citations (log: they span 0 to 100k+).
      size: n.pr !== undefined ? 3 + 14 * Math.sqrt(n.pr) : 2 + 2 * Math.log10(n.c + 1),
      color: clusterColor(n.cl, dark),
      cl: n.cl,
      // Saved layout if the map has one; otherwise random, and the live layout untangles it.
      x: n.px ?? Math.random(),
      y: n.py ?? Math.random(),
    })
  }
  // Faint by default: thousands of edges drawn opaque become a solid wall.
  for (const e of map.edges) graph.mergeEdge(e.s, e.t, { color: EDGE_COLOR, size: 0.5 })
  return graph
}
