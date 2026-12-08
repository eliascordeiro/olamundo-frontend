import { useEffect, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import { EmptyItems, FlowFooter, ItemsHeader, ProductSearch, QtyStepper, RemoveButton, StatusBadge } from '../../components/flow'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import { useToast } from '../../components/toastContext'
import QueryError from '../../components/QueryError'
import { useProductSearch } from '../catalog/queries'
import { fromCents, isoDate, money, plainDecimal, toCents } from '../payments/format'
import { useSuppliers } from '../suppliers/queries'
import { useCancelGoodsReceipt, useCreateGoodsReceipt, useGoodsReceipt, useGoodsReceipts, usePurchaseOrder, usePurchaseOrders } from './queries'
import PurchaseOrdersView from './PurchaseOrdersView'
import '../payments/payments.css'
import '../customers/customers.css'

const statusNames = { POSTED: 'Lançada', CANCELLED: 'Cancelada' }
const today = () => new Date().toLocaleDateString('sv-SE')
const emptyForm = () => ({ supplierId: '', purchaseOrderId: '', documentNumber: '', documentDate: today(), notes: '', pay: false, installments: '1', firstDueDate: '' })

function lineCents(line) {
  const unit = toCents(line.unitCost)
  const quantity = /^\d{1,7}$/.test(line.quantity) ? BigInt(line.quantity) : 0n
  return unit === null ? null : unit * quantity
}

function NewReceipt({ userId, store, onCreated }) {
  const creation = useCreateGoodsReceipt(userId, store.id)
  const [form, setForm] = useState(emptyForm)
  const [lines, setLines] = useState([])
  const [supplierSearch, setSupplierSearch] = useState('')
  const [supplierTerm, setSupplierTerm] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [error, setError] = useState('')
  const appliedOrder = useRef('')
  const pending = creation.pendingOperation
  const suppliers = useSuppliers(userId, store.id, supplierTerm, 0)
  const found = useProductSearch(userId, store.id, productSearch.trim())
  const pendingOrders = usePurchaseOrders(userId, store.id, { pending: true, supplierId: form.supplierId }, Boolean(form.supplierId))
  const chosenOrder = usePurchaseOrder(userId, store.id, form.purchaseOrderId)
  const dirty = lines.length > 0 || form.documentNumber !== '' || form.supplierId !== ''
  useUnsavedGuard(dirty)

  useEffect(() => {
    const order = chosenOrder.data
    if (!form.purchaseOrderId) { appliedOrder.current = ''; return }
    if (!order || order.id !== form.purchaseOrderId || appliedOrder.current === order.id) return
    appliedOrder.current = order.id
    setLines(order.lines.filter(line => line.pendingQuantity > 0).map(line => ({ productId: line.productId, name: line.productName,
      sku: line.sku, quantity: String(line.pendingQuantity), unitCost: String(line.unitCost).replace('.', ',') })))
  }, [chosenOrder.data, form.purchaseOrderId])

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
      if (!form.documentNumber.trim()) return setError('Informe o número da nota.')
      if (!form.documentDate) return setError('Informe a data da nota.')
      if (lines.length === 0) return setError('Adicione ao menos um produto.')
      for (const line of lines) {
        if (!/^\d{1,7}$/.test(line.quantity) || Number(line.quantity) < 1) return setError(`Quantidade inválida em ${line.name}.`)
        const cents = toCents(line.unitCost)
        if (cents === null || cents <= 0n) return setError(`Custo inválido em ${line.name}: use até duas casas decimais.`)
      }
      if (form.pay) {
        const installments = Number(form.installments)
        if (!Number.isInteger(installments) || installments < 1 || installments > 60) return setError('Parcelas devem ser de 1 a 60.')
        if (!form.firstDueDate) return setError('Informe o primeiro vencimento.')
      }
    }
    try {
      const created = await creation.submit({
        supplierId: form.supplierId, documentNumber: form.documentNumber.trim(), documentDate: form.documentDate,
        ...(form.notes.trim() && { notes: form.notes.trim() }),
        lines: lines.map(line => ({ productId: line.productId, quantity: Number(line.quantity), unitCost: plainDecimal(toCents(line.unitCost)) })),
        ...(form.pay && { payment: { installments: Number(form.installments), firstDueDate: form.firstDueDate } }),
        ...(form.purchaseOrderId && { purchaseOrderId: form.purchaseOrderId }),
      })
      setForm(emptyForm())
      setLines([])
      onCreated(created)
    } catch (err) { setError(err.message) }
  }

  if (pending) {
    return <form className="customer-form" aria-label="Lançar entrada de mercadoria" onSubmit={submit}>
      <p className="catalog-hint" role="status">Há uma entrada aguardando confirmação (NF {pending.documentNumber}, {pending.lines.length} item(ns)).
        Confirme o mesmo envio para evitar duplicação de estoque e contas.</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Lançando...' : 'Confirmar mesma entrada'}</button>
    </form>
  }

  return <form className="customer-form flow-form" aria-label="Lançar entrada de mercadoria" onSubmit={submit}>
    <fieldset disabled={creation.sending}>
      <div className="flow-section">
        <div className="flow-fields">
          <label className="flow-field"><span>Buscar fornecedor</span>
            <input type="search" maxLength={100} value={supplierSearch} placeholder="Nome do fornecedor" onChange={event => setSupplierSearch(event.target.value)} /></label>
          <label className="flow-field"><span>Fornecedor</span>
            <select aria-label="Fornecedor" value={form.supplierId} onChange={event => setForm(previous => ({ ...previous, supplierId: event.target.value, purchaseOrderId: '' }))}>
              <option value="">Escolha...</option>
              {(suppliers.data?.content ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
        </div>
        {form.supplierId && (pendingOrders.data?.content.length ?? 0) > 0 && <label className="flow-field"><span>Pedido de compra</span>
          <select aria-label="Pedido de compra" value={form.purchaseOrderId} onChange={event => { set('purchaseOrderId', event.target.value); if (!event.target.value) setLines([]) }}>
            <option value="">Sem pedido</option>
            {pendingOrders.data.content.map(order => <option key={order.id} value={order.id}>Pedido nº {order.number} · previsão {isoDate(order.expectedDate)}</option>)}
          </select></label>}
      </div>
      <div className="flow-fields">
        <label className="flow-field"><span>Número da nota</span>
          <input maxLength={30} value={form.documentNumber} onChange={event => set('documentNumber', event.target.value)} /></label>
        <label className="flow-field"><span>Data da nota</span>
          <input type="date" value={form.documentDate} onChange={event => set('documentDate', event.target.value)} /></label>
      </div>
      <label className="flow-field"><span>Observação (opcional)</span>
        <input maxLength={500} value={form.notes} onChange={event => set('notes', event.target.value)} /></label>
      <ProductSearch value={productSearch} onChange={setProductSearch} results={found.data?.content} fetching={found.isFetching}
        onAdd={addProduct} addLabel={product => `Adicionar ${product.name} à entrada`}
        isAdded={product => lines.some(line => line.productId === product.id)} />
      {lines.length === 0
        ? <EmptyItems>Busque um produto acima ou escolha um pedido de compra para trazer os itens pendentes.</EmptyItems>
        : <>
          <ItemsHeader count={lines.length} />
          <ul className="flow-items" aria-label="Itens da entrada">
            {lines.map(line => <li key={line.productId} className="flow-item with-cost">
              <div className="flow-info"><strong>{line.name}</strong><span>{line.sku}</span>
                <span className="flow-subtotal">Subtotal {lineCents(line) === null ? '—' : fromCents(lineCents(line))}</span></div>
              <label className="flow-cost"><span>Custo unitário de {line.name} (R$)</span>
                <input inputMode="decimal" maxLength={13} value={line.unitCost} onChange={event => setLine(line.productId, 'unitCost', event.target.value)} /></label>
              <QtyStepper name={line.name} value={line.quantity} onChange={quantity => setLine(line.productId, 'quantity', quantity)} />
              <RemoveButton name={line.name} onClick={() => setLines(previous => previous.filter(item => item.productId !== line.productId))} />
            </li>)}</ul></>}
      <div className="flow-section">
        <label className="flow-check"><input type="checkbox" checked={form.pay} onChange={event => set('pay', event.target.checked)} />
          Gerar contas a pagar</label>
        {form.pay && <div className="flow-fields">
          <label className="flow-field"><span>Parcelas</span>
            <input inputMode="numeric" maxLength={2} value={form.installments} onChange={event => set('installments', event.target.value)} /></label>
          <label className="flow-field"><span>Primeiro vencimento</span>
            <input type="date" value={form.firstDueDate} onChange={event => set('firstDueDate', event.target.value)} /></label>
        </div>}
      </div>
    </fieldset>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <FlowFooter summary="Soma ao estoque e atualiza o custo médio" total={`Total da nota: ${fromCents(total)}`}>
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Lançando...' : 'Lançar entrada'}</button>
    </FlowFooter>
  </form>
}

function Detail({ userId, store, id, onCancelled }) {
  const query = useGoodsReceipt(userId, store.id, id)
  const cancellation = useCancelGoodsReceipt(userId, store.id)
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

  if (query.isPending) return <p role="status">Carregando entrada...</p>
  if (query.isError) return <QueryError query={query} label="Não foi possível consultar a entrada" />
  const receipt = query.data
  return <section aria-label={`Entrada NF ${receipt.documentNumber}`}>
    <div className="flow-detail-head">
      <div className="flow-detail-meta">
        <span><strong>NF {receipt.documentNumber}</strong></span>
        <span>{receipt.supplierName}</span>
        <span>{isoDate(receipt.documentDate)}</span>
        <StatusBadge negative={receipt.status === 'CANCELLED'}>{statusNames[receipt.status]}</StatusBadge>
      </div>
      <p className="flow-money">Total {money(receipt.total)}{receipt.purchaseOrderNumber && <span className="flow-hint"> · Pedido nº {receipt.purchaseOrderNumber}</span>}</p>
      {receipt.notes && <p className="flow-hint">{receipt.notes}</p>}
      {receipt.status === 'CANCELLED' && <p className="flow-hint">Cancelada: {receipt.cancelReason}</p>}
    </div>
    <ul className="flow-items" aria-label="Itens da entrada">{receipt.lines.map(line => <li key={line.lineNo} className="flow-line">
      <div className="flow-info"><strong>{line.productName}</strong>
        <span>{line.quantity} × {money(line.unitCost)} = {money(line.lineTotal)}</span>
        <span>Custo: {line.previousCost ? money(line.previousCost) : 'sem custo'} → {money(line.newCost)}</span></div></li>)}</ul>
    {receipt.payables.length > 0 && <ul className="flow-items" style={{ marginTop: 16 }} aria-label="Contas a pagar da entrada">{receipt.payables.map(payable =>
      <li key={payable.id} className="flow-line"><div className="flow-info">
        <strong>Parcela {payable.installment}/{payable.installments} · {money(payable.amount)}</strong>
        <span>vence em {isoDate(payable.dueDate)} · {{ OPEN: 'Em aberto', PAID: 'Paga', CANCELLED: 'Cancelada' }[payable.status]}</span></div></li>)}</ul>}
    {receipt.status === 'POSTED' && !asking && <button type="button" className="secondary-button" style={{ marginTop: 16 }} onClick={() => setAsking(true)}>Cancelar entrada</button>}
    {asking && <form onSubmit={cancel} aria-label="Cancelar entrada" className="flow-cancel-box">
      <p className="flow-hint">O estoque será estornado e as parcelas em aberto canceladas. O custo médio já gravado não volta ao valor anterior.</p>
      <label className="flow-field"><span>Motivo</span><input maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <div className="order-actions">
        <button type="submit" className="primary-button" disabled={cancellation.isPending}>{cancellation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}</button>
        <button type="button" className="secondary-button" disabled={cancellation.isPending} onClick={() => { setAsking(false); setError('') }}>Voltar</button>
      </div>
    </form>}
    {error && <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
  </section>
}

export default function PurchasesPanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [creating, setCreating] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [view, setView] = useState('receipts')
  const notify = useToast()
  const receipts = useGoodsReceipts(userId, store.id, status, query, page, canWrite)

  useEffect(() => {
    const next = search.trim()
    if (next === query) return undefined
    const timer = setTimeout(() => { setQuery(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, query])

  if (!canWrite) {
    return <section className="receivables-panel" aria-label={`Compras de ${store.name}`}>
      <div className="catalog-heading"><div><span className="section-eyebrow">ENTRADA DE MERCADORIA</span><h2>Compras</h2>
        <p>Somente proprietário e gerente lançam e consultam entradas de mercadoria.</p></div></div>
    </section>
  }

  return <section className="receivables-panel" aria-label={`Compras de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">ENTRADA DE MERCADORIA</span><h2>Compras</h2>
      <p>Notas recebidas dos fornecedores: somam ao estoque, atualizam o custo médio e podem gerar as contas a pagar.</p></div>
      <span className="team-icon"><Icon name="truck" size={28} /></span></div>
    <div className="flow-tabs" role="group" aria-label="Seção de compras">
      <button type="button" aria-pressed={view === 'receipts'} onClick={() => setView('receipts')}>Entradas</button>
      <button type="button" aria-pressed={view === 'orders'} onClick={() => setView('orders')}>Pedidos</button>
    </div>
    {view === 'orders' ? <PurchaseOrdersView userId={userId} store={store} /> : <>
    <div className="flow-toolbar">
      <label className="flow-field"><span>Buscar entrada</span>
        <input type="search" maxLength={60} value={search} placeholder="Nota ou fornecedor" onChange={event => setSearch(event.target.value)} /></label>
      <label className="flow-field"><span>Situação</span>
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
          <option value="">Todas</option>
          <option value="POSTED">Lançadas</option>
          <option value="CANCELLED">Canceladas</option>
        </select></label>
      <button type="button" className="primary-button" onClick={() => setCreating(true)}>+ Lançar entrada</button>
    </div>
    {receipts.isPending ? <p role="status">Carregando entradas...</p>
      : receipts.isError && !receipts.data ? <QueryError query={receipts} label="Não foi possível carregar as entradas" />
        : receipts.data.content.length === 0 ? <p className="empty-state">Nenhuma entrada nesta página.</p>
          : <ul className="flow-cards" aria-label="Entradas de mercadoria">{receipts.data.content.map(receipt =>
            <li key={receipt.id} className="flow-card">
              <span className="flow-number">NF</span>
              <div className="flow-info"><strong>NF {receipt.documentNumber} · {receipt.supplierName}</strong>
                <span>{isoDate(receipt.documentDate)} · {money(receipt.total)} · <StatusBadge negative={receipt.status === 'CANCELLED'}>{statusNames[receipt.status]}</StatusBadge></span></div>
              <button type="button" className="secondary-button" aria-label={`Abrir NF ${receipt.documentNumber}`}
                onClick={() => setSelectedId(receipt.id)}>Abrir</button></li>)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das entradas">
      <button type="button" className="secondary-button" disabled={page === 0 || receipts.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!receipts.data?.hasNext || receipts.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
    {creating && <Modal title="Lançar entrada de mercadoria" onClose={() => setCreating(false)}>
      <NewReceipt userId={userId} store={store} onCreated={created => {
        notify(`Entrada NF ${created.documentNumber} lançada.`)
        setCreating(false)
      }} /></Modal>}
    {selectedId && <Modal title="Entrada de mercadoria" onClose={() => setSelectedId('')}>
      <Detail userId={userId} store={store} id={selectedId} onCancelled={() => { notify('Entrada cancelada.'); setSelectedId('') }} /></Modal>}
    </>}
  </section>
}
