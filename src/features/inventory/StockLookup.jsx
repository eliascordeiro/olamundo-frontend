import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { lookupStock } from '../../api'
import Modal from '../../components/Modal'
import QueryError from '../../components/QueryError'
import { money } from '../payments/format'

function Results({ userId, store }) {
  const [search, setSearch] = useState('')
  const q = search.trim()
  const result = useQuery({
    queryKey: ['stock-lookup', userId, store.id, q],
    queryFn: ({ signal }) => lookupStock(store.id, q, { signal }),
    enabled: q.length >= 2,
    staleTime: 0,
  })

  return <>
    <label className="flow-field"><span>Produto (nome ou código)</span>
      <input type="search" autoFocus maxLength={100} value={search} onChange={event => setSearch(event.target.value)} /></label>
    {q.length < 2 ? <p className="catalog-hint">Digite ao menos 2 caracteres para ver o saldo em todas as lojas.</p>
      : result.isPending ? <p role="status">Consultando estoque...</p>
        : result.isError ? <QueryError query={result} label="Não foi possível consultar o estoque" />
          : result.data.length === 0 ? <p className="flow-empty">Nenhum produto encontrado.</p>
            : <ul className="flow-items" aria-label="Saldo por loja">{result.data.map(item => <li key={item.sku} className="flow-line">
              <div className="flow-info"><strong>{item.name}</strong><span>{item.sku} · {money(item.price)}</span>
                <span>{item.stores.map(balance => `${balance.storeName}: ${balance.quantity}`).join(' · ')}</span></div>
              <b>{item.total} un.</b></li>)}</ul>}
  </>
}

/** Consulta de estoque somando as lojas da empresa (tecla F4; no legado, F5). */
export default function StockLookup({ userId, store }) {
  const [open, setOpen] = useState(false)
  return <>
    <div className="flow-actions flow-batch">
      <button type="button" className="secondary-button" data-hotkey="stock-lookup" title="Atalho: F4"
        onClick={() => setOpen(true)}>Estoque nas lojas</button>
    </div>
    {open && <Modal title="Estoque nas lojas" onClose={() => setOpen(false)}>
      <Results userId={userId} store={store} /></Modal>}
  </>
}
