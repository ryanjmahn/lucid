import { describe, expect, it } from 'vitest'
import sample from '../../public/maps/sample.json'
import { parseMap } from './schema'

describe('map schema', () => {
  it('accepts the sample map', () => {
    expect(parseMap(sample).nodes).toHaveLength(12)
  })

  it('rejects a wrong version', () => {
    expect(() => parseMap({ ...sample, v: 2 })).toThrow(/Invalid map file/)
  })

  it('rejects an edge to a missing node', () => {
    const bad = { ...sample, edges: [...sample.edges, { s: 'S01', t: 'NOPE' }] }
    expect(() => parseMap(bad)).toThrow(/missing node/)
  })

  it('rejects duplicate node ids', () => {
    const bad = { ...sample, nodes: [...sample.nodes, sample.nodes[0]] }
    expect(() => parseMap(bad)).toThrow(/duplicate node id S01/)
  })

  it('rejects a node in an unknown cluster', () => {
    const bad = { ...sample, nodes: [{ ...sample.nodes[0], cl: 9 }, ...sample.nodes.slice(1)] }
    expect(() => parseMap(bad)).toThrow(/unknown cluster 9/)
  })
})
