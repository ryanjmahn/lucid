import { describe, expect, it } from 'vitest'
import worldModels from '../../public/maps/world-models.json'
import { parseMap } from '../data/schema'
import { analyzeMap, labelClusters, MAX_CLUSTERS, OTHER } from './analyze'

const real = parseMap(worldModels)

describe('analyzeMap', () => {
  const out = analyzeMap({ ...real, clusters: [] })

  it('produces a valid map where every paper is in a known group', () => {
    expect(parseMap(out)).toBeTruthy() // schema checks every cl matches a cluster
    expect(out.nodes.every((n) => n.cl !== undefined)).toBe(true)
    expect(out.clusters.filter((c) => c.id !== OTHER).length).toBeLessThanOrEqual(MAX_CLUSTERS)
  })

  it('scales influence so the top paper is 1', () => {
    expect(Math.max(...out.nodes.map((n) => n.pr!))).toBe(1)
  })

  it('gives each role to about 3% of papers, one role per paper', () => {
    for (const r of ['f', 'b', 'r'] as const) {
      const k = out.nodes.filter((n) => n.ro === r).length
      expect(k).toBeGreaterThan(0)
      expect(k).toBeLessThanOrEqual(Math.round(out.nodes.length * 0.03))
    }
  })

  it('gives the same groups on every run', () => {
    expect(analyzeMap({ ...real, clusters: [] }).nodes.map((n) => n.cl)).toEqual(out.nodes.map((n) => n.cl))
  })
})

describe('labelClusters', () => {
  const crispr = ['CRISPR screens in cells', 'Pooled CRISPR screens at scale', 'CRISPR screens of perturbation']
  const rna = ['Single-cell RNA atlas', 'RNA velocity of single cells', 'Single-cell RNA in tumors']
  const shared = ['Perturbation response prediction', 'Perturbation of cells']

  it('names a group by what sets it apart, and no two labels share a word', () => {
    const [a, b] = labelClusters([crispr, rna], [...crispr, ...rna, ...shared])
    expect(a.toLowerCase()).toContain('crispr')
    expect(b.toLowerCase()).toMatch(/single-cell|rna/)
    const words = (s: string) => s.toLowerCase().split(/[ ,]+/)
    expect(words(a).filter((w) => words(b).includes(w))).toEqual([])
  })
})
