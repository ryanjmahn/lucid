import type Graph from 'graphology'
import FA2Layout from 'graphology-layout-forceatlas2/worker'
import { useEffect, useRef } from 'react'
import Sigma from 'sigma'
import { layoutSettings } from '../graph/layout'

const LAYOUT_MS = 4000 // long enough for ~500 nodes to settle; the worker keeps the UI responsive meanwhile
const dark = matchMedia('(prefers-color-scheme: dark)').matches
const FADED = dark ? '#2a2a2e' : '#e4e4e7'
const LABEL = dark ? '#e4e4e7' : '#18181b'
const EDGE_FOCUS = dark ? 'rgba(200, 200, 220, 0.6)' : 'rgba(60, 60, 80, 0.5)'

// liveLayout: only for maps without saved positions (the sample, and live mode later).
type Props = { graph: Graph; liveLayout: boolean; selected: string | null; onSelect: (id: string | null) => void }

export default function GraphView({ graph, liveLayout, selected, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null)
  const sigma = useRef<Sigma>(null)
  // Sigma's callbacks are created once; refs let them see the latest props.
  const selectedRef = useRef(selected)
  const onSelectRef = useRef(onSelect)
  useEffect(() => {
    onSelectRef.current = onSelect
  }, [onSelect])

  useEffect(() => {
    let hovered: string | null = null
    // Hover wins over selection, so you can peek at other papers while one is open.
    const focus = () => hovered ?? selectedRef.current
    const near = (node: string, f: string) => node === f || graph.areNeighbors(node, f)

    const s = new Sigma(graph, container.current!, {
      // v4 defaults to sizes in graph units; ours are pixels.
      settings: { itemSizesReference: 'screen', hideEdgesOnMove: true, labelRenderedSizeThreshold: 10 },
      nodeReducer: (node) => {
        const f = focus()
        if (!f || near(node, f)) return { labelColor: LABEL, labelVisibility: node === f ? 'visible' : 'auto' }
        return { color: FADED, label: null }
      },
      edgeReducer: (edge) => {
        const f = focus()
        if (!f) return {}
        return graph.hasExtremity(edge, f) ? { color: EDGE_FOCUS, size: 1 } : { visibility: 'hidden' }
      },
    })
    const redraw = () => s.refresh({ skipIndexation: true })
    s.on('enterNode', ({ node }) => ((hovered = node), redraw()))
    s.on('leaveNode', () => ((hovered = null), redraw()))
    s.on('clickNode', ({ node }) => onSelectRef.current(node))
    s.on('clickStage', () => onSelectRef.current(null))
    sigma.current = s

    // ForceAtlas2 in a Web Worker: the main thread only receives positions and redraws.
    const layout = liveLayout ? new FA2Layout(graph, { settings: layoutSettings(graph) }) : null
    layout?.start()
    const timer = setTimeout(() => layout?.stop(), LAYOUT_MS)

    return () => {
      clearTimeout(timer)
      layout?.kill()
      s.kill()
      sigma.current = null
    }
  }, [graph, liveLayout])

  useEffect(() => {
    selectedRef.current = selected
    sigma.current?.refresh({ skipIndexation: true })
  }, [selected])

  return <div ref={container} className="graph" />
}
