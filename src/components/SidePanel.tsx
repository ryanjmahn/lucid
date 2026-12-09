import type Graph from 'graphology'
import type { MapNode } from '../data/schema'
import { clusterColor } from '../graph/colors'
import { dark, ROLES } from './shared'

type Props = {
  node: MapNode
  graph: Graph
  group?: string // label of the paper's group
  rank?: number // 1 = most influential in the map
  isSeed: boolean
  onClose: () => void
}

export default function SidePanel({ node, graph, group, rank, isSeed, onClose }: Props) {
  const link = node.oa ?? (node.doi && `https://doi.org/${node.doi}`)
  return (
    <aside className="panel" aria-label="Paper details">
      <button type="button" onClick={onClose} className="close">
        Close
      </button>
      <h2>{node.t}</h2>
      <p>{node.a.join(', ')}</p>
      <p className="meta">{[node.y, node.ve].filter(Boolean).join(' · ')}</p>
      {(group || node.ro || isSeed) && (
        <p className="tags">
          {group && (
            <span>
              <span className="swatch" style={{ background: clusterColor(node.cl, dark) }} />
              {group}
            </span>
          )}
          {node.ro && <span>{ROLES[node.ro][0]}</span>}
          {isSeed && <span>Seed paper</span>}
        </p>
      )}
      <dl>
        {rank !== undefined && (
          <>
            <dt>Influence in this map</dt>
            <dd>
              #{rank} of {graph.order}
            </dd>
          </>
        )}
        <dt>Citations (all of OpenAlex)</dt>
        <dd>{node.c.toLocaleString()}</dd>
        <dt>Cited by, in this map</dt>
        <dd>{graph.inDegree(node.id)}</dd>
        <dt>References, in this map</dt>
        <dd>{graph.outDegree(node.id)}</dd>
      </dl>
      {node.ab && <p className="abstract">{node.ab}</p>}
      <p className="links">
        {link && (
          <a href={link} target="_blank" rel="noreferrer">
            Read the paper
          </a>
        )}
        <a href={`https://openalex.org/${node.id}`} target="_blank" rel="noreferrer">
          OpenAlex record
        </a>
      </p>
    </aside>
  )
}
