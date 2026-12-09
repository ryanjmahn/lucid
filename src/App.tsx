import { useEffect, useState } from 'react'
import { MapIndexSchema, type MapIndex } from './data/schema'
import MapPage from './pages/MapPage'

// Hash routing (#/map/<id>): GitHub Pages only serves real files, so a path like /map/x would 404 on reload.
const useHash = () => {
  const [hash, setHash] = useState(location.hash)
  useEffect(() => {
    const on = () => setHash(location.hash)
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash
}

export default function App() {
  const mapId = useHash().match(/^#\/map\/([a-z0-9-]+)$/)?.[1]
  return mapId ? <MapPage key={mapId} id={mapId} /> : <Gallery />
}

function Gallery() {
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
      {error && <p role="alert">Could not load the list of maps: {error}</p>}
      {!maps && !error && <p>Loading maps...</p>}
      {maps?.length === 0 && <p>No prebuilt maps yet.</p>}
      {/* Maps come in config order, so groups appear in the order their first map does. */}
      {[...new Set(maps?.map((m) => m.g ?? 'Maps'))].map((group) => (
        <section key={group}>
          <h2>{group}</h2>
          <ul>
            {maps!
              .filter((m) => (m.g ?? 'Maps') === group)
              .map((m) => (
                <li key={m.id}>
                  <a href={`#/map/${m.id}`}>{m.title}</a>: {m.n} papers, {m.e} citations. Built{' '}
                  {new Date(m.built).toLocaleDateString()}.
                </li>
              ))}
          </ul>
        </section>
      ))}
    </main>
  )
}
