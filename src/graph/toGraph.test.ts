import { describe, expect, it } from 'vitest'
import sample from '../../public/maps/sample.json'
import { parseMap } from '../data/schema'
import { layoutMap } from './layout'
import { toGraph } from './toGraph'

describe('toGraph', () => {
  const map = parseMap(sample)
  const graph = toGraph(map)

  it('keeps every node and edge', () => {
    expect(graph.order).toBe(map.nodes.length)
    expect(graph.size).toBe(map.edges.length)
  })

  it('points edges from citing to cited', () => {
    const e = map.edges[0]
    expect(graph.hasDirectedEdge(e.s, e.t)).toBe(true)
  })

  it('makes more-cited papers bigger', () => {
    const [lo, hi] = [...map.nodes].sort((a, b) => a.c - b.c).filter((_, i, a) => i === 0 || i === a.length - 1)
    expect(graph.getNodeAttribute(hi.id, 'size')).toBeGreaterThan(graph.getNodeAttribute(lo.id, 'size'))
  })
})

describe('layoutMap', () => {
  it('gives every node a position that toGraph then uses', () => {
    const laid = layoutMap(parseMap(sample), 50)
    for (const n of laid.nodes) expect(Number.isFinite(n.px) && Number.isFinite(n.py)).toBe(true)
    expect(parseMap(laid)).toEqual(laid) // still a valid map file
    const g = toGraph(laid)
    expect(g.getNodeAttribute(laid.nodes[0].id, 'x')).toBe(laid.nodes[0].px)
  })
})

it('parks unlinked papers just outside the linked ones', () => {
  const map = parseMap(sample)
  const lone = { ...map.nodes[0], id: 'LONE' }
  const laid = layoutMap({ ...map, nodes: [...map.nodes, lone] }, 50)
  const dist = (n: (typeof laid.nodes)[number]) => Math.hypot(n.px!, n.py!)
  const maxLinked = Math.max(...laid.nodes.filter((n) => n.id !== 'LONE').map(dist))
  expect(dist(laid.nodes.at(-1)!)).toBeLessThan(maxLinked * 3) // not flung far away
})
