import { useMemo, useState } from 'react'
import Icon from './Icon'
import Modal from './Modal'

const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Ctrl+K: salta para qualquer tela digitando parte do nome; setas escolhem e Enter abre. */
export default function CommandPalette({ sections, current, onSelect, onClose }) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const matches = useMemo(() => sections.filter(item => plain(item.label).includes(plain(query.trim()))), [sections, query])

  function choose(item) {
    onClose()
    onSelect(item.id)
  }

  return <Modal title="Ir para" onClose={onClose}>
    <div className="palette">
      <input type="search" autoFocus autoComplete="off" aria-label="Buscar tela" placeholder="Digite o nome da tela" value={query}
        onChange={event => { setQuery(event.target.value); setActive(0) }}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') { event.preventDefault(); setActive(index => Math.min(index + 1, matches.length - 1)) }
          else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(index => Math.max(index - 1, 0)) }
          else if (event.key === 'Enter' && matches[active]) { event.preventDefault(); choose(matches[active]) }
        }} />
      {matches.length === 0 ? <p className="flow-empty-hint" role="status">Nenhuma tela encontrada.</p>
        : <ul className="palette-list" aria-label="Telas">{matches.map((item, index) => <li key={item.id}>
          <button type="button" aria-current={index === active ? 'true' : undefined} onClick={() => choose(item)} onMouseEnter={() => setActive(index)}>
            <Icon name={item.icon} size={18} /><span>{item.label}</span>{item.id === current && <small>Você está aqui</small>}
          </button></li>)}</ul>}
      <p className="palette-hint"><kbd>↑</kbd> <kbd>↓</kbd> escolhem · <kbd>Enter</kbd> abre · <kbd>Esc</kbd> fecha</p>
    </div>
  </Modal>
}
