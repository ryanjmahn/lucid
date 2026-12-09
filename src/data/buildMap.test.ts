import { describe, expect, it } from 'vitest'
import { buildMap, findDuplicates, type Client } from './buildMap'
import type { Work } from './openalex'
import { parseMap } from './schema'

const work = (id: string, refs: string[] = [], citations = 0, title = `Paper ${id}`): Work => ({
  id,
  title,
  authors: ['Ada'],
  year: 2020,
  citations,
  refs,
})

/** In-memory stand-in for the OpenAlex client over a fixed set of works. */
function fakeClient(works: Work[], searchHits: string[] = []): Client & { fetched: string[] } {
  const byId = new Map(works.map((w) => [w.id, w]))
  const fetched: string[] = []
  return {
    fetched,
    getWork: async (id) => byId.get(id)!,
    getWorks: async (ids) => (fetched.push(...ids), ids.flatMap((id) => byId.get(id) ?? [])),
    citing: async (id, limit = 100) =>
      works.filter((w) => w.refs.includes(id)).sort((a, b) => b.citations - a.citations).slice(0, limit),
    search: async (_q, limit = 25) => searchHits.slice(0, limit).map((id) => byId.get(id)!),
  }
}

// S cites R1, R2. C1, C2 cite S. C1 and C2 both cite F (co-cited, not linked to S). X is unrelated.
const field = [
  work('S', ['R1', 'R2']),
  work('R1'),
  work('R2'),
  work('C1', ['S', 'R1', 'F'], 50),
  work('C2', ['S', 'F'], 10),
  work('F', [], 999),
  work('X', ['R1']),
]

describe('buildMap', () => {
  it('pulls refs, citing papers and co-cited papers, and keeps only map-internal edges', async () => {
    const client = fakeClient(field, ['S'])
    const map = parseMap(await buildMap(client, { kind: 'work', q: 'some title' }))
    expect(map.nodes.map((n) => n.id).sort()).toEqual(['C1', 'C2', 'F', 'R1', 'R2', 'S'])
    expect(map.edges).toContainEqual({ s: 'C1', t: 'F' })
    expect(map.meta.seeds).toEqual(['S'])
    expect(map.meta.title).toBe('Paper S')
    expect(map.meta.id).toBe('some-title')
  })

  it('trims to maxNodes by links inside the map, always keeping seeds', async () => {
    const map = await buildMap(fakeClient(field, ['S']), { kind: 'work', q: 'x' }, { maxNodes: 3 })
    // Links inside the pool: C1 3; R1, C2, F 2 each; R2 1. X never enters the pool.
    // F has 2 links but 999 citations: under 3% of them are here, so it ranks last.
    // R1 and C2 tie at 2; C2 wins on citations.
    const kept = ['C1', 'C2', 'S']
    expect(map.nodes.map((n) => n.id).sort()).toEqual(kept)
    expect(map.edges.every((e) => kept.includes(e.s) && kept.includes(e.t))).toBe(true)
  })

  it('uses top search results as seeds for a topic', async () => {
    const map = await buildMap(fakeClient(field, ['S', 'C1']), { kind: 'topic', q: 'Neural nets' }, { topicSeeds: 2 })
    expect(map.meta.seeds).toEqual(['S', 'C1'])
    expect(map.meta.title).toBe('Neural nets')
  })

  it('merges duplicate records and keeps their links', async () => {
    const t = 'A Long Enough Title About Graph Neural Networks'
    const dupField = [work('S', ['P1', 'P2', 'R']), work('P1', [], 100, t), work('P2', ['R'], 5, t.toUpperCase() + '.'), work('R')]
    const map = parseMap(await buildMap(fakeClient(dupField, ['S']), { kind: 'work', q: 'x' }))
    expect(map.nodes.map((n) => n.id).sort()).toEqual(['P1', 'R', 'S'])
    // P2's citation of R now belongs to P1.
    expect(map.edges).toEqual(expect.arrayContaining([{ s: 'S', t: 'P1' }, { s: 'S', t: 'R' }, { s: 'P1', t: 'R' }]))
    expect(map.edges).toHaveLength(3)
  })

  it('starts from a hand-picked list of papers', async () => {
    const map = await buildMap(fakeClient(field), { kind: 'works', q: ['S', 'C1'] })
    expect(map.meta.seeds).toEqual(['S', 'C1'])
    expect(map.meta.title).toBe('Paper S')
  })

  it('ranks a famous paper that is barely cited here below a field paper', async () => {
    // Both are cited by A and B; G is cited 100k times elsewhere, L only by this field.
    const pool = [work('S', [], 0), work('A', ['S', 'G', 'L']), work('B', ['S', 'G', 'L']), work('G', [], 100_000), work('L', [], 30)]
    const map = await buildMap(fakeClient(pool, ['S']), { kind: 'work', q: 'S' }, { maxNodes: 4 })
    expect(map.nodes.map((n) => n.id)).toContain('L')
    expect(map.nodes.map((n) => n.id)).not.toContain('G')
  })

  it('fails clearly when nothing is found', async () => {
    await expect(buildMap(fakeClient([]), { kind: 'topic', q: 'zzz' })).rejects.toThrow(/No papers found/)
  })
})

it('does not merge short titles', () => {
  expect(findDuplicates([work('A', [], 0, 'Introduction'), work('B', [], 0, 'Introduction')]).size).toBe(0)
})
