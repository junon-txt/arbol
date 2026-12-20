import React from 'react'
import { nameToGradient, initials, yearsDisplay } from '../utils/avatar.js'

const LABEL_W = 136

// A partner without a row in the sheet: a quiet placeholder, not clickable
function ExternalNode({ member }) {
  const { size } = member
  return (
    <div
      className="absolute flex flex-col items-center select-none"
      style={{ left: member.x, top: member.y, width: size }}
      title={`${member.name} (sin ficha)`}
    >
      <div
        className="rounded-full bg-white border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 font-semibold text-sm"
        style={{ width: size, height: size }}
      >
        {initials(member.name)}
      </div>
      <p
        className="mt-2 text-center text-[11px] text-slate-400 leading-tight truncate"
        style={{ width: LABEL_W, marginLeft: (size - LABEL_W) / 2 }}
      >
        {member.name}
      </p>
    </div>
  )
}

export default function PersonNode({ member, isSelected, onClick }) {
  if (member.external) return <ExternalNode member={member} />
  const { size } = member
  const years = yearsDisplay(member)
  return (
    <div
      data-person={member.id}
      onClick={onClick}
      className="absolute flex flex-col items-center cursor-pointer select-none group"
      style={{ left: member.x, top: member.y, width: size }}
    >
      {/* Avatar circle — the white ring separates it from the lines and the dotted background */}
      <div
        className={[
          'rounded-full overflow-hidden transition-all duration-200 ring-4 ring-white',
          isSelected
            ? 'outline outline-2 outline-offset-4 outline-violet-500 shadow-xl shadow-violet-200/60'
            : 'shadow-md shadow-slate-300/60 group-hover:shadow-lg group-hover:scale-105',
        ].join(' ')}
        style={{ width: size, height: size }}
      >
        {member.photo ? (
          <img src={member.photo} alt={member.name} className="w-full h-full object-cover" draggable={false} />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-white font-semibold text-xl tracking-wide"
            style={{ background: nameToGradient(member.name) }}
          >
            {initials(member.name)}
          </div>
        )}
      </div>

      {/* Name + years — wider than the avatar so text isn't clipped */}
      <div className="mt-2.5 text-center" style={{ width: LABEL_W, marginLeft: (size - LABEL_W) / 2 }}>
        <p className="text-[13px] font-semibold text-slate-800 leading-tight line-clamp-2 group-hover:text-violet-700 transition-colors">
          {member.name}
        </p>
        {years && <p className="text-[11px] text-slate-400 mt-0.5 tabular-nums">{years}</p>}
      </div>
    </div>
  )
}
