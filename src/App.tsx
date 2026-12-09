import { useEffect, useState } from 'react'
import { parseMap, type LucidMap } from './data/schema'

export default function App() {
  const [map, setMap] = useState<LucidMap>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    // BASE_URL is "/" locally and "/<repo>/" on GitHub Pages.
    fetch(`${import.meta.env.BASE_URL}maps/sample.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json) => setMap(parseMap(json)))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <main>
      <h1>Lucid</h1>
      <p>See any research field as a living map.</p>
      {error && <p role="alert">Could not load the sample map: {error}</p>}
      {!map && !error && <p>Loading sample map...</p>}
      {map && (
        <p>
          {map.meta.title}: {map.nodes.length} papers, {map.edges.length} citations,{' '}
          {map.clusters.length} clusters.
        </p>
      )}
    </main>
  )
}
