import { useEffect, useState } from 'react'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import { useToast } from '../../components/toastContext'
import QueryError from '../../components/QueryError'
import { useProductSearch } from '../catalog/queries'
import { fromCents, isoDate, money, plainDecimal, toCents } from '../payments/format'
import { useSuppliers } from '../suppliers/queries'
import { useCancelPurchaseOrder, useCreatePurchaseOrder, usePurchaseOrder, usePurchaseOrders } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'

const orderStatusNames = { OPEN: 'Aberto', PARTIAL: 'Recebido em parte', RECEIVED: 'Recebido', CANCELLED: 'Cancelado' }
const emptyForm = () => ({ supplierId: '', expectedDate: '', notes: '' })

function lineCents(line) {
  const unit = toCents(line.unitCost)
  const quantity = /^\d{1,7}$/.test(line.quantity) ? BigInt(line.quantity) : 0n
  return unit === null ? null : unit * quantity
}

function NewOrder({ userId, store, onCreated }) {
  const creation = useCreatePurchaseOrder(userId, store.id)
  const [form, setForm] = useState(emptyForm)
  const [lines, setLines] = useState([])
  const [supplierSearch, setSupplierSearch] = useState('')
  const [supplierTerm, setSupplierTerm] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [error, setError] = useState('')
  const pending = creation.pendingOperation
  const suppliers = useSuppliers(userId, store.id, supplierTerm, 0)
  const found = useProductSearch(userId, store.id, productSearch.trim())
  useUnsavedGuard(lines.length > 0 || form.supplierId !== '' || form.expectedDate !== '')

  useEffect(() => {
    const next = supplierSearch.trim()
    if (next === supplierTerm) return undefined
    const timer = setTimeout(() => setSupplierTerm(next), 300)
    return () => clearTimeout(timer)
  }, [supplierSearch, supplierTerm])

  const set = (name, value) => setForm(previous => ({ ...previous, [name]: value }))
  const setLine = (productId, name, value) => setLines(previous => previous.map(line => line.productId === productId ? { ...line, [name]: value } : line))
  const total = lines.reduce((sum, line) => sum + (lineCents(line) ?? 0n), 0n)

  function addProduct(product) {
    setError('')
    setProductSearch('')
    setLines(previous => previous.some(line => line.productId === product.id) ? previous
      : [...previous, { productId: product.id, name: product.name, sku: product.sku, quantity: '1',
        unitCost: product.cost ? String(product.cost).replace('.', ',') : '' }])
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!pending) {
      if (!form.supplierId) return setError('Escolha o fornecedor.')
      if (!form.expectedDate) return setError('Informe a previsão de entrega.')
      if (form.expectedDate < new Date().toLocaleDateString('sv-SE')) return setError('A previsão de entrega não pode estar no passado.')
      if (lines.length === 0) return setError('Adicione ao menos um produto.')
      for (const line of lines) {
        if (!/^\d{1,7}$/.test(line.quantity) || Number(line.quantity) < 1) return setError(`Quantidade inválida em ${line.name}.`)
        const cents = toCents(line.unitCost)
        if (cents === null || cents <= 0n) return setError(`Custo inválido em ${line.name}: use até duas casas decimais.`)
      }
    }
    try {
      const created = await creation.submit({
        supplierId: form.supplierId, expectedDate: form.expectedDate,
        ...(form.notes.trim() && { notes: form.notes.trim() }),
        lines: lines.map(line => ({ productId: line.productId, quantity: Number(line.quantity), unitCost: plainDecimal(toCents(line.unitCost)) })),
      })
      setForm(emptyForm())
      setLines([])
      onCreated(created)
    } catch (err) { setError(err.message) }
  }

  if (pending) {
    return <form className="customer-form" aria-label="Novo pedido de compra" onSubmit={submit}>
      <p className="catalog-hint" role="status">Há um pedido aguardando confirmação ({pending.lines.length} item(ns)). Confirme o mesmo envio para evitar duplicação.</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Enviando...' : 'Confirmar mesmo pedido'}</button>
    </form>
  }

  return <form className="customer-form" aria-label="Novo pedido de compra" onSubmit={submit}>
    <p className="catalog-hint">O pedido registra o que foi pedido ao fornecedor. Estoque e custo só mudam quando a mercadoria chega, pela entrada de mercadoria.</p>
    <fieldset disabled={creation.sending}>
      <div className="customer-fields">
        <label>Buscar fornecedor
          <input type="search" maxLength={100} value={supplierSearch} onChange={event => setSupplierSearch(event.target.value)} /></label>
        <label>Fornecedor
          <select aria-label="Fornecedor" value={form.supplierId} onChange={event => set('supplierId', event.target.value)}>
            <option value="">Escolha...</option>
            {(suppliers.data?.content ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
        <label>Previsão de entrega
          <input type="date" value={form.expectedDate} onChange={event => set('expectedDate', event.target.value)} /></label>
        <label>Observação
          <input maxLength={500} value={form.notes} onChange={event => set('notes', event.target.value)} /></label>
      </div>
      <label>Adicionar produto
        <input type="search" maxLength={100} value={productSearch} placeholder="Nome ou código (2 letras ou mais)"
          onChange={event => setProductSearch(event.target.value)} /></label>
      {found.data?.content.length > 0 && productSearch.trim().length >= 2 && <ul className="receivables-list" aria-label="Produtos encontrados">
        {found.data.content.map(product => <li key={product.id} className="receivable">
          <div className="receivable-main"><strong>{product.name}</strong><span>{product.sku}</span></div>
          <button type="button" className="secondary-button" aria-label={`Adicionar ${product.name} ao pedido`}
            onClick={() => addProduct(product)}>Adicionar</button></li>)}</ul>}
      {lines.length > 0 && <ul className="receivables-list" aria-label="Itens do pedido">
        {lines.map(line => <li key={line.productId} className="receivable">
          <div className="receivable-main"><strong>{line.name}</strong><span>{line.sku}</span>
            <span>Subtotal {lineCents(line) === null ? '—' : fromCents(lineCents(line))}</span></div>
          <div className="payment-row">
            <label>Quantidade de {line.name}
              <input inputMode="numeric" maxLength={7} value={line.quantity} onChange={event => setLine(line.productId, 'quantity', event.target.value)} /></label>
            <label>Custo unitário de {line.name} (R$)
              <input inputMode="decimal" maxLength={13} value={line.unitCost} onChange={event => setLine(line.productId, 'unitCost', event.target.value)} /></label>
            <button type="button" className="secondary-button" aria-label={`Remover ${line.name}`}
              onClick={() => setLines(previous => previous.filter(item => item.productId !== line.productId))}>Remover</button>
          </div></li>)}</ul>}
      <p><strong>Total do pedido: {fromCents(total)}</strong></p>
    </fieldset>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Enviando...' : 'Criar pedido'}</button>
  </form>
}

function Detail({ userId, store, id, onCancelled }) {
  const query = usePurchaseOrder(userId, store.id, id)
  const cancellation = useCancelPurchaseOrder(userId, store.id)
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')

  async function cancel(event) {
    event.preventDefault()
    setError('')
    if (reason.trim().length < 2) return setError('Informe o motivo com pelo menos 2 caracteres.')
    try {
      await cancellation.mutateAsync({ id, reason: reason.trim() })
      onCancelled()
    } catch (err) { setError(err.message) }
  }

  if (query.isPending) return <p role="status">Carregando pedido...</p>
  if (query.isError) return <QueryError query={query} label="Não foi possível consultar o pedido" />
  const order = query.data
  return <section aria-label={`Pedido de compra ${order.number}`}>
    <p><strong>Pedido nº {order.number}</strong> · {order.supplierName} · {orderStatusNames[order.status]}</p>
    <p>Pedido em {isoDate(order.orderDate)} · previsão {isoDate(order.expectedDate)} · total {money(order.total)}{order.notes && ` · ${order.notes}`}</p>
    {order.status === 'CANCELLED' && <p className="catalog-hint">Cancelado: {order.cancelReason}</p>}
    <ul className="receivables-list" aria-label="Itens do pedido">{order.lines.map(line => <li key={line.lineNo} className="receivable">
      <div className="receivable-main"><strong>{line.productName}</strong>
        <span>{line.quantity} × {money(line.unitCost)} = {money(line.lineTotal)}</span>
        <span>Recebido {line.receivedQuantity} · pendente {line.pendingQuantity}</span></div></li>)}</ul>
    {order.status === 'OPEN' && !asking && <button type="button" className="secondary-button" onClick={() => setAsking(true)}>Cancelar pedido</button>}
    {order.status === 'PARTIAL' && <p className="catalog-hint">Há mercadoria recebida: para cancelar o pedido, cancele antes as entradas ligadas a ele.</p>}
    {asking && <form onSubmit={cancel} aria-label="Cancelar pedido" className="receivable-pay">
      <label>Motivo<input maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <div className="order-actions">
        <button type="submit" className="primary-button" disabled={cancellation.isPending}>{cancellation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}</button>
        <button type="button" className="secondary-button" disabled={cancellation.isPending} onClick={() => { setAsking(false); setError('') }}>Voltar</button>
      </div>
    </form>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
  </section>
}

export default function PurchaseOrdersView({ userId, store }) {
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [creating, setCreating] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const notify = useToast()
  const orders = usePurchaseOrders(userId, store.id, { status, q: query, page })

  useEffect(() => {
    const next = search.trim()
    if (next === query) return undefined
    const timer = setTimeout(() => { setQuery(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, query])

  return <div>
    <button type="button" className="primary-button" onClick={() => setCreating(true)}>+ Novo pedido</button>
    <label className="receivables-filter">Situação do pedido
      <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
        <option value="">Todos</option>
        {Object.entries(orderStatusNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    <label className="receivables-filter">Buscar pedido
      <input type="search" maxLength={60} value={search} placeholder="Número ou fornecedor" onChange={event => setSearch(event.target.value)} /></label>
    {orders.isPending ? <p role="status">Carregando pedidos...</p>
      : orders.isError && !orders.data ? <QueryError query={orders} label="Não foi possível carregar os pedidos" />
        : orders.data.content.length === 0 ? <p className="empty-state">Nenhum pedido nesta página.</p>
          : <ul className="receivables-list" aria-label="Pedidos de compra">{orders.data.content.map(order =>
            <li key={order.id} className="receivable">
              <div className="receivable-main"><strong>Pedido nº {order.number} · {order.supplierName}</strong>
                <span>previsão {isoDate(order.expectedDate)} · {money(order.total)} · {orderStatusNames[order.status]}</span></div>
              <button type="button" className="secondary-button" aria-label={`Abrir pedido ${order.number}`}
                onClick={() => setSelectedId(order.id)}>Abrir</button></li>)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas dos pedidos">
      <button type="button" className="secondary-button" disabled={page === 0 || orders.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!orders.data?.hasNext || orders.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
    {creating && <Modal title="Novo pedido de compra" onClose={() => setCreating(false)}>
      <NewOrder userId={userId} store={store} onCreated={created => {
        notify(`Pedido nº ${created.number} criado.`)
        setCreating(false)
      }} /></Modal>}
    {selectedId && <Modal title="Pedido de compra" onClose={() => setSelectedId('')}>
      <Detail userId={userId} store={store} id={selectedId} onCancelled={() => { notify('Pedido cancelado.'); setSelectedId('') }} /></Modal>}
  </div>
}
