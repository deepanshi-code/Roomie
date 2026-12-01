import { useState } from 'react';
import Icon from './Icon.jsx';

/**
 * Pick up to `max` written prompts and answer them in your own words.
 * value: [{ id, answer }]; prompts: [{ id, label }] from meta.
 */
export default function PromptEditor({ value, onChange, prompts, max = 3, maxLength = 160 }) {
  const [picking, setPicking] = useState(false);
  const labelFor = (id) => prompts.find((p) => p.id === id)?.label ?? id;
  const unused = prompts.filter((p) => !value.some((v) => v.id === p.id));

  const update = (i, patch) => onChange(value.map((v, n) => (n === i ? { ...v, ...patch } : v)));
  const remove = (i) => onChange(value.filter((_, n) => n !== i));
  const add = (id) => { onChange([...value, { id, answer: '' }]); setPicking(false); };

  return (
    <div className="pe">
      {value.map((p, i) => (
        <div key={p.id} className="pe-card">
          <div className="pe-card-head">
            <select value={p.id} onChange={(e) => update(i, { id: e.target.value })} aria-label="Prompt">
              <option value={p.id}>{labelFor(p.id)}</option>
              {unused.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
            </select>
            <button type="button" className="icon-btn pe-remove" onClick={() => remove(i)} aria-label={`Remove "${labelFor(p.id)}"`}><Icon name="x" size={16} /></button>
          </div>
          <textarea
            rows={2} maxLength={maxLength} value={p.answer} placeholder="Write your answer…"
            onChange={(e) => update(i, { answer: e.target.value })} aria-label={`Answer to "${labelFor(p.id)}"`}
          />
          <span className="pe-count muted small">{p.answer.length}/{maxLength}</span>
        </div>
      ))}

      {value.length < max && (picking ? (
        <div className="pe-pick" role="listbox" aria-label="Choose a prompt">
          {unused.map((u) => (
            <button type="button" key={u.id} className="pe-option" onClick={() => add(u.id)}>{u.label}<Icon name="chevron" size={15} /></button>
          ))}
          <button type="button" className="link pe-cancel" onClick={() => setPicking(false)}>Cancel</button>
        </div>
      ) : (
        <button type="button" className="pe-add" onClick={() => setPicking(true)}>
          <Icon name="edit" size={16} />{value.length ? 'Add another prompt' : 'Choose a prompt'}
          <span className="muted small">{value.length}/{max}</span>
        </button>
      ))}
    </div>
  );
}
