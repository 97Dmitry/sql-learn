import {useId, useLayoutEffect, useMemo, useRef, useState} from 'react'
import {CodeXml, KeyRound, Maximize, Minus, Plus, Table2} from 'lucide-react'
import {cx, IconButton} from '../../../shared/ui'
import {words} from '../../../shared/lib'
import type {Catalog, ForeignKey, Relation} from '../model/catalog'

const width = 190, height = 66, dx = 244, dy = 112

// Place hubs near the centre, then their neighbours in the nearest free cells.
// The same layout is used for any subset of the live catalog, including cycles.
function layout({tables, links}: Catalog) {
  const count = tables.length
  const cols = Math.min(count, Math.max(2, Math.round(Math.sqrt(count))))
  const rows = Math.ceil(count / cols)
  const neighbours = new Map(tables.map(t => [t.id, new Set<string>()]))
  for (const {child, parent} of links) {
    neighbours.get(child)!.add(parent)
    neighbours.get(parent)!.add(child)
  }
  const slots = tables.map((_, i) => ({x: i % cols, y: Math.floor(i / cols)}))
  const positions = new Map<string, {x: number; y: number}>()
  const byDegree = [...tables].sort((a, b) => neighbours.get(b.id)!.size - neighbours.get(a.id)!.size)
  for (const table of byDegree) {
    const near = [...neighbours.get(table.id)!].flatMap(id => positions.get(id) ?? [])
    const cost = ({x, y}: typeof slots[number]) => near.reduce((sum, p) =>
      sum + (p.x - x) ** 2 + (p.y - y) ** 2, ((x - (cols - 1)/2) ** 2 + (y - (rows - 1)/2) ** 2) / 10)
    const best = slots.reduce((a, b) => cost(a) <= cost(b) ? a : b)
    positions.set(table.id, best)
    slots.splice(slots.indexOf(best), 1)
  }
  const order = (t: Relation) => positions.get(t.id)!.y * cols + positions.get(t.id)!.x
  const nodes = [...tables].sort((a, b) => order(a) - order(b))
  const lines = links.map(fk => {
    const a = positions.get(fk.child)!, b = positions.get(fk.parent)!
    const x = (a.x + .5) * dx, y = (a.y + .5) * dy
    const u = (b.x + .5) * dx, v = (b.y + .5) * dy
    // Route long paths in the gaps. Spread ports on each side so distinct
    // foreign keys between the same tables remain visible.
    const side = Math.sign(u - x) || 1, step = Math.sign(v - y) || 1
    const horizontal = Math.abs(b.x - a.x) === 1
    const vertical = !horizontal && Math.abs(b.y - a.y) === 1
    const path = (offset: number) => {
      if (a === b) return `M${x + width/2} ${y + 8 + offset} h17 v-24 H${x + width/2}`
      if (horizontal) {
        const mid = (x + u)/2 + offset
        return `M${x + side*width/2} ${y + offset} H${mid} V${v + offset} H${u - side*width/2}`
      }
      if (vertical) {
        const mid = (y + v)/2 + offset
        return `M${x + offset} ${y + step*height/2} V${mid} H${u + offset} V${v - step*height/2}`
      }
      if (x === u) {
        const edge = a.x === cols-1 ? -1 : 1
        return `M${x + edge*width/2} ${y + offset} H${x + edge*dx/2 + offset} V${v + offset} H${x + edge*width/2}`
      }
      if (y === v) {
        const edge = a.y === rows-1 ? -1 : 1
        return `M${x + offset} ${y + edge*height/2} V${y + edge*dy/2 + offset} H${u + offset} V${y + edge*height/2}`
      }
      return `M${x + side*width/2} ${y + offset} H${x + side*dx/2 + offset} V${y + step*dy/2 + offset} H${u - side*dx/2 + offset} V${v + offset} H${u - side*width/2}`
    }
    return {fk, path}
  })
  return {nodes, lines, cols, w: cols * dx, h: rows * dy}
}

export function Graph({tables, links, selected, matches, choose}: Catalog & {
  selected: Relation; matches: Set<string>; choose: (t: Relation) => void
}) {
  const graph = useMemo(() => layout({tables, links}), [tables, links])
  const [zoom, setZoom] = useState<number | 'fit'>()
  const [fit, setFit] = useState(1)
  const scale = zoom === 'fit' ? fit : zoom ?? Math.max(.85, fit)
  const viewport = useRef<HTMLDivElement>(null)
  const current = useRef<HTMLButtonElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const view = viewport.current!
    const observer = new ResizeObserver(() => {
      setFit(Math.min(1.16, view.clientWidth / graph.w, view.clientHeight / graph.h))
    })
    observer.observe(view)
    return () => observer.disconnect()
  }, [graph.w, graph.h])
  useLayoutEffect(() => {
    current.current?.scrollIntoView({block:'nearest', inline:'nearest'})
  }, [selected, scale, graph])
  const direct = (fk: ForeignKey) => fk.child === selected.id || fk.parent === selected.id

  return <section className="er-map" aria-label="Граф связей">
    <div className="er-canvas" ref={viewport} tabIndex={-1}>
      <div style={{width: graph.w * scale, height: graph.h * scale, margin:'auto'}}>
        <div className="er-stage" style={{width: graph.w, height: graph.h, transform: `scale(${scale})`,
          gridTemplateColumns: `repeat(${graph.cols}, 1fr)`, gridAutoRows: dy}}>
          <svg width={graph.w} height={graph.h} aria-hidden="true">
            {[false, true].map(active => <g key={String(active)} className={cx('er-edges', active && 'active')}>
              <defs>
                <marker id={id + active} viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" orient="auto" markerUnits="userSpaceOnUse">
                  <path d="M0 0 L8 4 L0 8 Z" fill="currentColor"/>
                </marker>
              </defs>
              {graph.lines.map(({fk, path}, i) => direct(fk) === active && <path
                key={i} d={path(((i * 3) % 7 - 3) * 4)} stroke="currentColor" fill="none" strokeLinejoin="round"
                markerEnd={`url(#${id + active})`}/>)}
            </g>)}
          </svg>
          {graph.nodes.map((table, i) => {
            const active = selected === table
            const pk = table.keys.find(k => k.primary)
            const marked = matches.has(table.id)
            return <button key={table.id} ref={active ? current : undefined} data-table={table.id}
              className={cx('er-node', marked && 'in-query')} aria-label={table.id}
              title={table.id} aria-pressed={active} tabIndex={active ? 0 : -1}
              onClick={() => choose(table)} onKeyDown={e => {
                if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
                const next = {ArrowUp: i-graph.cols, ArrowDown: i+graph.cols, ArrowLeft: i-1, ArrowRight: i+1,
                  Home: 0, End: graph.nodes.length-1}[e.key]
                if (next === undefined) return
                e.preventDefault()
                if (graph.nodes[next]) {
                  choose(graph.nodes[next])
                  e.currentTarget.parentElement!.querySelectorAll('button')[next].focus()
                }
              }}>
              <span><Table2 size={15}/><b>{table.name}</b>{marked && <CodeXml size={16} aria-label="В SQL"/>}</span>
              <span>{table.schema === 'sandbox' && <em>sandbox</em>}
                {pk ? <><KeyRound size={13}/><code>{pk.columns.join(', ')}</code></> :
                  `${table.columns.length} ${words(table.columns.length, ['столбец','столбца','столбцов'])}`}</span>
            </button>
          })}
        </div>
      </div>
    </div>
    <div className="er-legend">
      <span>{tables.length} {words(tables.length, ['таблица','таблицы','таблиц'])}</span>
      <span>Внешний ключ → ключ родительской таблицы</span>
      <span className="success-text"><CodeXml size={15}/> В SQL</span>
      <span className="push">
        <IconButton icon={Minus} label="Уменьшить" disabled={scale <= .5} onClick={() => setZoom(Math.max(.5, scale-.15))}/>
        <IconButton icon={Maximize} label="Уместить диаграмму в окне" onClick={() => setZoom('fit')}/>
        <IconButton icon={Plus} label="Увеличить" disabled={scale >= 1.75} onClick={() => setZoom(Math.min(1.75, scale+.15))}/>
      </span>
    </div>
  </section>
}
