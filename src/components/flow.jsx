import { useRef } from 'react'
import './flow.css'

// Blocos compartilhados das telas de lançamento (transferências, entradas, pedidos).

export function FlowField({ label, children }) {
  return <label className="flow-field"><span>{label}</span>{children}</label>
}

export function StatusBadge({ negative, children }) {
  return <span className={`flow-badge${negative ? ' cancelled' : ''}`}>{children}</span>
}

export function FlowToolbar({ children }) {
  return <div className="flow-toolbar">{children}</div>
}

/** Busca de produto: Enter adiciona o primeiro resultado e o foco volta ao campo. */
export function ProductSearch({ value, onChange, results, fetching, onAdd, addLabel, isAdded, inputRef }) {
  const fallback = useRef(null)
  const ref = inputRef ?? fallback
  const visible = value.trim().length >= 2 ? results ?? [] : null
  return <div className="flow-search">
    <label className="flow-field"><span>Adicionar produto</span>
      <span className="flow-search-box">
        <input ref={ref} type="search" maxLength={100} value={value} autoComplete="off"
          placeholder="Digite o nome ou o código (2 letras ou mais)"
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => {
            if (event.key === 'Enter' && visible?.length) { event.preventDefault(); onAdd(visible[0]); ref.current?.focus() }
          }} />
      </span></label>
    {visible && (visible.length > 0
      ? <ul className="flow-results" aria-label="Produtos encontrados">
        {visible.map(product => <li key={product.id}>
          <div className="flow-info"><strong>{product.name}</strong><span>{product.sku}</span></div>
          <button type="button" className="secondary-button" aria-label={addLabel(product)}
            onClick={() => { onAdd(product); ref.current?.focus() }}>{isAdded(product) ? 'Já incluído' : 'Adicionar'}</button></li>)}</ul>
      : !fetching && <p className="flow-empty-hint" role="status">Nenhum produto encontrado.</p>)}
  </div>
}

export function QtyStepper({ name, value, onChange }) {
  const set = next => onChange(String(Math.max(1, next)))
  return <div className="flow-qty">
    <button type="button" aria-label={`Diminuir ${name}`} disabled={Number(value) <= 1} onClick={() => set((Number(value) || 0) - 1)}>−</button>
    <label><span className="flow-sr">Quantidade de {name}</span>
      <input inputMode="numeric" maxLength={10} value={value} onFocus={event => event.target.select()}
        onChange={event => onChange(event.target.value)} /></label>
    <button type="button" aria-label={`Aumentar ${name}`} onClick={() => set((Number(value) || 0) + 1)}>+</button>
  </div>
}

export function RemoveButton({ name, onClick }) {
  return <button type="button" className="flow-remove" aria-label={`Remover ${name}`} title="Remover" onClick={onClick}>✕</button>
}

export function EmptyItems({ children }) {
  return <div className="flow-empty"><strong>Nenhum item ainda</strong><span>{children}</span></div>
}

export function ItemsHeader({ count }) {
  return <div className="flow-items-header"><h3>Itens</h3><span>{count} {count === 1 ? 'produto' : 'produtos'}</span></div>
}

export function FlowFooter({ summary, total, children }) {
  return <div className="flow-footer">
    <div className="flow-total"><span>{summary}</span><strong>{total}</strong></div>
    {children}
  </div>
}
