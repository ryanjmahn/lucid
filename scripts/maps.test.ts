import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { MapIndexSchema, MapsConfigSchema, parseMap } from '../src/data/schema.ts'

const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'))

it('maps.config.json, the gallery index and every committed map are valid', () => {
  const config = MapsConfigSchema.parse(read('maps.config.json'))
  expect(new Set(config.map((m) => m.id)).size).toBe(config.length)
  for (const entry of MapIndexSchema.parse(read('public/maps/index.json'))) {
    const map = parseMap(read(`public/maps/${entry.id}.json`))
    expect(map.nodes).toHaveLength(entry.n)
    expect(map.edges).toHaveLength(entry.e)
  }
})
