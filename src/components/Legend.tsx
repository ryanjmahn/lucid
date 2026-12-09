import type { LucidMap } from '../data/schema'
import { clusterColor } from '../graph/colors'
import { dark, ROLES } from './shared'

type Props = { map: LucidMap; selected: string | null; onPick: (id: string) => void }

export default function Legend({ map, selected, onPick }: Props) {
  const count = new Map<number, number>()
  for (const n of map.nodes) if (n.cl !== undefined) count.set(n.cl, (count.get(n.cl) ?? 0) + 1)

  return (
    <aside className="legend" aria-label="Groups and key papers">
      {map.clusters.length > 0 && (
        <section>
          <h2>Groups</h2>
          <ul className="groups">
            {map.clusters.map((c) => (
              <li key={c.id}>
                <span className="swatch" style={{ background: clusterColor(c.id, dark) }} />
                <span>{c.l}</span>
                <span className="meta">{count.get(c.id) ?? 0}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(Object.keys(ROLES) as (keyof typeof ROLES)[]).map((role) => {
        const papers = map.nodes
          .filter((n) => n.ro === role)
          .sort((a, b) => (b.pr ?? 0) - (a.pr ?? 0))
          .slice(0, 5)
        if (!papers.length) return null
        return (
          <section key={role}>
            <h2>{ROLES[role][0]}</h2>
            <p className="meta">{ROLES[role][1]}</p>
            <ul className="papers">
              {papers.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => onPick(n.id)} aria-pressed={n.id === selected}>
                    <span className="swatch" style={{ background: clusterColor(n.cl, dark) }} />
                    <span>
                      {n.t} <span className="meta">{n.y}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )
      })}
      {map.clusters.length > 0 && (
        <p className="meta note">
          Groups, labels and roles are computed from citation links and title words. No person reviewed them.
        </p>
      )}
    </aside>
  )
}
