import React, { useRef, useState, useCallback, useEffect, useLayoutEffect } from 'react'
import PersonNode from './PersonNode.jsx'
const PAD = 40
const clampScale = s => Math.min(3, Math.max(0.2, s))

const STROKE = { child: '#CBD5E1', couple: '#C4B5FD', extra: '#CBD5E1' }

// Fits the whole drawing in the viewport (never enlarging past 100%)
function fitTransform(rect, width, height) {
  const scale = Math.min((rect.width - 2 * PAD) / width, (rect.height - 2 * PAD) / height, 1)
  return {
    scale,
    x: (rect.width - width * scale) / 2,
    y: Math.max(PAD, (rect.height - height * scale) / 2),
  }
}

const ICONS = {
  in:  'M10 4v12M4 10h12',
  out: 'M4 10h12',
  fit: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4',
}

export default function TreeView({ nodes, lines, width, height, selected, onSelect }) {
  const wrapRef = useRef(null)
  const dragRef = useRef(null)
  const touchRef = useRef(null)
  const [tf, setTf] = useState({ x: PAD, y: PAD, scale: 1 })

  const fit = useCallback(() => {
    const rect = wrapRef.current?.getBoundingClientRect()
    if (rect && nodes.length) setTf(fitTransform(rect, width, height))
  }, [nodes.length, width, height])

  // Center the tree in the viewport on first render
  useLayoutEffect(fit, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Zoom around the middle of the viewport (buttons)
  const zoomBy = factor => {
    const rect = wrapRef.current.getBoundingClientRect()
    const ox = rect.width / 2, oy = rect.height / 2
    setTf(t => {
      const next = clampScale(t.scale * factor)
      const r = next / t.scale
      return { scale: next, x: ox - (ox - t.x) * r, y: oy - (oy - t.y) * r }
    })
  }

  /* ── Drag (pointer) ── */
  // Touch is handled by the touch handlers below (they also do pinch), so ignore it here
  const onPointerDown = useCallback(e => {
    if (e.pointerType === 'touch' || e.target.closest('[data-person]')) return
    e.currentTarget.setPointerCapture(e.pointerId)
    dragRef.current = { sx: e.clientX - tf.x, sy: e.clientY - tf.y }
  }, [tf])

  const onPointerMove = useCallback(e => {
    const drag = dragRef.current
    if (!drag) return
    // Read the ref now: the updater runs later, when a pointerup may already have cleared it
    setTf(t => ({ ...t, x: e.clientX - drag.sx, y: e.clientY - drag.sy }))
  }, [])

  const onPointerUp = useCallback(() => { dragRef.current = null }, [])

  /* ── Wheel zoom ── */
  // Attached natively: React's wheel listener is passive, so preventDefault() there wouldn't stop page scroll
  useEffect(() => {
    const el = wrapRef.current
    const onWheel = e => {
      e.preventDefault()
      const rect = el.getBoundingClientRect()
      const ox = e.clientX - rect.left
      const oy = e.clientY - rect.top
      setTf(t => {
        const next = clampScale(t.scale * (e.deltaY > 0 ? 0.9 : 1.1))
        const r = next / t.scale
        return { scale: next, x: ox - (ox - t.x) * r, y: oy - (oy - t.y) * r }
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  /* ── Touch ── */
  const onTouchStart = useCallback(e => {
    if (e.touches.length === 2) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
      touchRef.current = { dist: d, scale: tf.scale }
    } else {
      dragRef.current = { sx: e.touches[0].clientX - tf.x, sy: e.touches[0].clientY - tf.y }
    }
  }, [tf])

  const onTouchMove = useCallback(e => {
    e.preventDefault()
    if (e.touches.length === 2 && touchRef.current) {
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY)
      const next = clampScale(touchRef.current.scale * (d / touchRef.current.dist))
      setTf(t => ({ ...t, scale: next }))
    } else if (e.touches.length === 1 && dragRef.current) {
      const drag = dragRef.current
      const { clientX, clientY } = e.touches[0]
      setTf(t => ({ ...t, x: clientX - drag.sx, y: clientY - drag.sy }))
    }
  }, [])

  const onTouchEnd = useCallback(() => { dragRef.current = null; touchRef.current = null }, [])

  return (
    <div
      ref={wrapRef}
      // relative: clip the canvas to this box; select-none: a drag must not start a text
      // selection, which makes the browser auto-scroll the whole page out of view
      className="relative w-full h-full overflow-hidden select-none cursor-grab active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{
        touchAction: 'none',
        // Dotted paper that pans and zooms with the tree
        backgroundImage: 'radial-gradient(circle, #CBD5E1 1px, transparent 1.2px)',
        backgroundSize: `${24 * tf.scale}px ${24 * tf.scale}px`,
        backgroundPosition: `${tf.x}px ${tf.y}px`,
      }}
    >
      {/* Transformed canvas */}
      <div
        style={{
          position: 'absolute',
          transformOrigin: '0 0',
          transform: `translate(${tf.x}px,${tf.y}px) scale(${tf.scale})`,
          width,
          height,
        }}
      >
        {/* Connection lines */}
        <svg
          style={{ position: 'absolute', inset: 0, overflow: 'visible', pointerEvents: 'none' }}
          width={width}
          height={height}
        >
          {lines.map(({ key, d, kind }) => (
            <path
              key={key}
              d={d}
              fill="none"
              stroke={STROKE[kind]}
              strokeWidth={kind === 'couple' ? 2.5 : 2}
              strokeDasharray={kind === 'extra' ? '5 5' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </svg>

        {/* Person nodes */}
        {nodes.map(m => (
          <PersonNode
            key={m.id}
            member={m}
            isSelected={m.id === selected}
            onClick={e => { e.stopPropagation(); onSelect(m.id) }}
          />
        ))}
      </div>

      {/* HUD — zoom buttons */}
      <div className="absolute bottom-5 right-5 flex flex-col gap-1.5">
        {[
          ['in', 'Acercar', () => zoomBy(1.2)],
          ['out', 'Alejar', () => zoomBy(1 / 1.2)],
          ['fit', 'Ver todo', fit],
        ].map(([icon, name, onClick]) => (
          <button
            key={icon}
            aria-label={name}
            title={name}
            onClick={onClick}
            className="w-9 h-9 rounded-xl bg-white border border-gray-200 shadow-sm text-gray-500 hover:bg-gray-50 hover:text-gray-800 transition-colors flex items-center justify-center"
          >
            <svg viewBox="0 0 20 20" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d={ICONS[icon]} />
            </svg>
          </button>
        ))}
      </div>

      {/* HUD — hint */}
      <p className="absolute bottom-5 left-5 max-w-[calc(100%-6rem)] text-xs text-gray-400 bg-white/70 backdrop-blur px-3 py-1.5 rounded-lg border border-gray-100 shadow-sm">
        Scrolleá para hacer zoom · Arrastrá para navegar · Tocá un perfil para ver más
      </p>
    </div>
  )
}
