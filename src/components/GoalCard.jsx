import { useState } from 'react'
import { Pencil, Target } from 'lucide-react'
import { useStore } from '../lib/store.jsx'
import { SECTIONS } from '../lib/sections.js'
import { goalPace } from '../lib/stats.js'

export default function GoalCard({ section, year, done }) {
  const { state, dispatch } = useStore()
  const sec = SECTIONS[section]
  const goal = state.goals[section]?.[year] || 0
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(goal || (section === 'films' ? 52 : 50))
  const isThisYear = year === new Date().getFullYear()
  const pace = isThisYear ? goalPace(done, goal) : goal ? { pct: Math.min(100, Math.round((done / goal) * 100)), diff: 0 } : null

  const save = (e) => {
    e.preventDefault()
    dispatch({ type: 'goal', section, year, value: draft })
    setEditing(false)
  }

  if (editing || (!goal && isThisYear)) {
    return (
      <form className="goal goal-edit" onSubmit={save}>
        <Target size={22} className="goal-icon" />
        <label className="goal-edit-label">
          <span>{year} goal: </span>
          <input type="number" min="1" max="2000" inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={`Number of ${sec.nouns} for ${year}`} />
          <span> {sec.nouns}</span>
        </label>
        <div className="row-gap">
          {goal > 0 && <button type="button" className="btn btn-ghost btn-small" onClick={() => setEditing(false)}>Cancel</button>}
          <button type="submit" className="btn btn-primary btn-small">{goal ? 'Update' : 'Set goal'}</button>
        </div>
        {!goal && <p className="muted small goal-hint">One a week is 52. No pressure — you can change it whenever.</p>}
      </form>
    )
  }
  if (!goal) return null

  const left = Math.max(0, goal - done)
  let paceText = ''
  if (done >= goal) paceText = 'Goal reached. Anything else is a bonus.'
  else if (isThisYear && pace) {
    if (pace.diff > 0) paceText = `${pace.diff} ahead of schedule`
    else if (pace.diff < 0) paceText = `${-pace.diff} behind — a rainy weekend fixes that`
    else paceText = 'Right on schedule'
  }

  return (
    <div className="goal">
      <div className="goal-ring" style={{ '--pct': pace.pct }} aria-hidden="true"><span>{pace.pct}%</span></div>
      <div className="goal-body">
        <p className="goal-count"><strong>{done}</strong> of {goal} {sec.nouns} in {year}</p>
        <div className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={done} aria-label="Goal progress"><span style={{ width: `${pace.pct}%` }} /></div>
        <p className="muted small">{paceText}{left > 0 && done < goal ? ` · ${left} to go` : ''}</p>
      </div>
      <button type="button" className="icon-btn subtle" onClick={() => { setDraft(goal); setEditing(true) }} aria-label="Edit goal"><Pencil size={16} /></button>
    </div>
  )
}
