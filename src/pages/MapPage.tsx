import { useEffect, useMemo, useState } from 'react'
import GraphView from '../components/GraphView'
import Legend from '../components/Legend'
import { dark } from '../components/shared'
import SidePanel from '../components/SidePanel'
import { parseMap, type LucidMap } from '../data/schema'
import { toGraph } from '../graph/toGraph'

export default function MapPage({ id }: { id: string }) {
  const [map, setMap] = useState<LucidMap>()
  const [error, setError] = useState<string>()
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}maps/${id}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json) => setMap(parseMap(json)))
      .catch((e: Error) => setError(e.message))
  }, [id])

  const graph = useMemo(() => map && toGraph(map, dark), [map])
  const byId = useMemo(() => new Map(map?.nodes.map((n) => [n.id, n])), [map])
  const rank = useMemo(() => {
    const ranked = (map?.nodes ?? []).filter((n) => n.pr !== undefined).sort((a, b) => b.pr! - a.pr!)
    return new Map(ranked.map((n, i) => [n.id, i + 1]))
  }, [map])
  const node = selected ? byId.get(selected) : undefined

  if (error)
    return (
      <main>
        <p role="alert">Could not load this map: {error}</p>
        <a href="#/">Back to all maps</a>
      </main>
    )
  if (!map || !graph)
    return (
      <main>
        <p>Loading map...</p>
      </main>
    )

  return (
    <div className="map-page">
      <header>
        <a href="#/">Lucid</a>
        <h1>{map.meta.title}</h1>
        <span className="meta">
          {map.nodes.length} papers, {map.edges.length} citations
        </span>
      </header>
      <div className="map-body">
        <Legend map={map} selected={selected} onPick={setSelected} />
        <GraphView
          graph={graph}
          clusters={map.clusters}
          liveLayout={map.nodes.some((n) => n.px === undefined)}
          selected={selected}
          onSelect={setSelected}
        />
        {node && (
          <SidePanel
            node={node}
            graph={graph}
            group={map.clusters.find((c) => c.id === node.cl)?.l}
            rank={rank.get(node.id)}
            isSeed={!!map.meta.seeds?.includes(node.id)}
            onClose={() => setSelected(null)}
          />
        )}
      </div>
    </div>
  )
}
