import { useEffect, useState } from 'react'
import { MapIndexSchema, type MapIndex } from './data/schema'

export default function App() {
  const [maps, setMaps] = useState<MapIndex>()
  const [error, setError] = useState<string>()

  useEffect(() => {
    // BASE_URL is "/" locally and "/<repo>/" on GitHub Pages.
    fetch(`${import.meta.env.BASE_URL}maps/index.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((json) => setMaps(MapIndexSchema.parse(json)))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <main>
      <h1>Lucid</h1>
      <p>See any research field as a living map.</p>
      <h2>Prebuilt maps</h2>
      {error && <p role="alert">Could not load the list of maps: {error}</p>}
      {!maps && !error && <p>Loading maps...</p>}
      {maps?.length === 0 && <p>No prebuilt maps yet.</p>}
      <ul>
        {maps?.map((m) => (
          <li key={m.id}>
            {m.title}: {m.n} papers, {m.e} citations. Built {new Date(m.built).toLocaleDateString()}.
          </li>
        ))}
      </ul>
    </main>
  )
}
