import { useEffect, useState } from 'react'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import { useToast } from '../../components/toastContext'
import QueryError from '../../components/QueryError'
import { FlowField, FlowFooter, FlowToolbar, StatusBadge } from '../../components/flow'
import { fromCents, isoDate, money, plainDecimal, toCents } from '../payments/format'
import { useCustomers } from '../customers/queries'
import { useCancelCustomerReceipt, useCreateCustomerReceipt, useCustomerReceipt, useCustomerReceipts } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'
import './receipts.css'

const deliveryNames = { NORMAL: 'Normal', ENCOMENDA: 'Encomenda' }
const paymentNames = { CREDITO: 'Crédito', DEBITO: 'Débito', DINHEIRO: 'Dinheiro', CARNE: 'Carnê', OUTROS: 'Outros' }
const statusNames = { ISSUED: 'Emitido', CANCELLED: 'Cancelado' }
const today = () => new Date().toLocaleDateString('sv-SE')
const emptyItem = () => ({ productCode: '', description: '', quantity: '1' })
const emptyValues = () => ({ customerId: '', issueDate: today(), amount: '', lines: ['', '', '', ''],
  deliveryType: 'NORMAL', paymentMethod: 'DINHEIRO', items: [] })

function NewReceipt({ userId, store, onCreated }) {
  const creation = useCreateCustomerReceipt(userId, store.id)
  const [values, setValues] = useState(emptyValues)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [error, setError] = useState('')
  const pending = creation.pendingOperation
  const customers = useCustomers(userId, store.id, term, 0)
  useUnsavedGuard(JSON.stringify(values) !== JSON.stringify({ ...emptyValues() }))

  useEffect(() => {
    const next = search.trim()
    if (next === term) return undefined
    const timer = setTimeout(() => setTerm(next), 300)
    return () => clearTimeout(timer)
  }, [search, term])

  const shown = pending ? { customerId: pending.customerId, issueDate: pending.issueDate,
    amount: String(pending.amount).replace('.', ','), lines: [0, 1, 2, 3].map(index => pending.descriptionLines[index] ?? ''),
    deliveryType: pending.deliveryType, paymentMethod: pending.paymentMethod,
    items: pending.items.map(item => ({ productCode: item.productCode ?? '', description: item.description, quantity: String(item.quantity) })) } : values
  const set = (name, value) => setValues(previous => ({ ...previous, [name]: value }))
  const setLine = (index, value) => set('lines', values.lines.map((line, position) => position === index ? value : line))
  const setItem = (index, name, value) => set('items', values.items.map((item, position) => position === index ? { ...item, [name]: value } : item))

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cents = toCents(values.amount)
    if (!pending) {
      if (!values.customerId) return setError('Escolha o cliente.')
      if (cents === null || cents <= 0n) return setError('Informe o valor com até duas casas decimais.')
      if (!values.issueDate) return setError('Informe a data.')
      if (values.items.some(item => item.description.trim().length === 0 || !/^[1-9]\d{0,3}$/.test(item.quantity))) {
        return setError('Cada produto precisa de descrição e quantidade de 1 a 9999.')
      }
    }
    try {
      const created = await creation.submit({
        customerId: values.customerId, issueDate: values.issueDate, amount: plainDecimal(cents ?? 0n),
        descriptionLines: values.lines.map(line => line.trim()).filter(Boolean),
        deliveryType: values.deliveryType, paymentMethod: values.paymentMethod,
        items: values.items.map(item => ({ ...(item.productCode.trim() && { productCode: item.productCode.trim() }),
          description: item.description.trim(), quantity: Number(item.quantity) })),
      })
      setValues(emptyValues())
      onCreated(created)
    } catch (err) { setError(err.message) }
  }

  const typedAmount = toCents(shown.amount)
  const options = customers.data?.content ?? []
  return <form className="flow-form" aria-label="Emitir recibo" onSubmit={submit}>
    <fieldset className="flow-fieldset" disabled={creation.sending || Boolean(pending)}>
      <div className="flow-section">
        <h3>Cliente</h3>
        <div className="flow-fields">
          <FlowField label="Buscar cliente">
            <input type="search" maxLength={100} value={search} onChange={event => setSearch(event.target.value)} /></FlowField>
          <FlowField label="Cliente">
            <select aria-label="Cliente" value={shown.customerId} onChange={event => set('customerId', event.target.value)}>
              <option value="">Escolha o cliente</option>
              {options.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              {pending && !options.some(item => item.id === pending.customerId) && <option value={pending.customerId}>Cliente escolhido</option>}
            </select></FlowField>
        </div>
      </div>
      <div className="flow-section">
        <h3>Recibo</h3>
        <div className="flow-fields three">
          <FlowField label="Data">
            <input type="date" value={shown.issueDate} onChange={event => set('issueDate', event.target.value)} /></FlowField>
          <FlowField label="Valor (R$)">
            <input inputMode="decimal" maxLength={13} value={shown.amount} onChange={event => set('amount', event.target.value)} /></FlowField>
          <FlowField label="Entrega">
            <select aria-label="Entrega" value={shown.deliveryType} onChange={event => set('deliveryType', event.target.value)}>
              {Object.entries(deliveryNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></FlowField>
          <FlowField label="Pagamento">
            <select aria-label="Pagamento" value={shown.paymentMethod} onChange={event => set('paymentMethod', event.target.value)}>
              {Object.entries(paymentNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}</select></FlowField>
        </div>
        <div className="receipt-lines">
          {shown.lines.map((line, index) => <FlowField key={index} label={`Descrição, linha ${index + 1}`}>
            <input maxLength={70} value={line} onChange={event => setLine(index, event.target.value)} /></FlowField>)}
        </div>
      </div>
      <div className="flow-section">
        <h3>Produtos</h3>
        <div className="receipt-items">
          {shown.items.map((item, index) => <div className="receipt-item-row" key={index}>
            <FlowField label={`Código ${index + 1}`}>
              <input maxLength={20} value={item.productCode} onChange={event => setItem(index, 'productCode', event.target.value)} /></FlowField>
            <FlowField label={`Descrição do produto ${index + 1}`}>
              <input maxLength={60} value={item.description} onChange={event => setItem(index, 'description', event.target.value)} /></FlowField>
            <FlowField label={`Quantidade ${index + 1}`}>
              <input inputMode="numeric" maxLength={4} value={item.quantity} onChange={event => setItem(index, 'quantity', event.target.value)} /></FlowField>
            <button type="button" className="secondary-button" aria-label={`Remover produto ${index + 1}`}
              onClick={() => set('items', values.items.filter((_, position) => position !== index))}>Remover</button>
          </div>)}
        </div>
        {!pending && values.items.length < 30 && <button type="button" className="secondary-button"
          onClick={() => set('items', [...values.items, emptyItem()])}>+ Adicionar produto</button>}
      </div>
    </fieldset>
    {pending && <p className="flow-hint" role="status">Há uma emissão aguardando confirmação. Confirme o mesmo envio para evitar duplicação.</p>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <FlowFooter summary="Valor do recibo" total={typedAmount === null ? 'R$ 0,00' : fromCents(typedAmount)}>
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Emitindo...'
        : pending ? 'Confirmar mesma emissão' : 'Emitir recibo'}</button>
    </FlowFooter>
  </form>
}

function Sheet({ userId, store, id, onBack }) {
  const receipt = useCustomerReceipt(userId, store.id, id)
  if (receipt.isPending) return <p role="status">Carregando recibo...</p>
  if (receipt.isError) return <QueryError query={receipt} label="Não foi possível carregar o recibo" />
  const data = receipt.data
  return <div>
    <div className="receipt-sheet-actions">
      <button type="button" className="secondary-button" onClick={onBack}>Voltar</button>
      <button type="button" className="primary-button" onClick={() => window.print()}>Imprimir recibo</button>
    </div>
    <article className="receipt-sheet" aria-label={`Recibo ${data.number}`}>
      <header>
        <div><h2>Recibo nº {data.number}</h2><p>{store.name}</p></div>
        <div><p>Data: {isoDate(data.issueDate)}</p>
          {data.status === 'CANCELLED' && <p className="receipt-cancelled-mark">CANCELADO</p>}</div>
      </header>
      <p>Cliente: <strong>{data.customerName}</strong>{data.customerDocument && ` · ${data.customerDocument}`}</p>
      <p>Valor: <strong>{money(data.amount)}</strong></p>
      <p>Pagamento: {paymentNames[data.paymentMethod]} · Entrega: {deliveryNames[data.deliveryType]}</p>
      {data.descriptionLines.map((line, index) => <p key={index}>{line}</p>)}
      {data.items.length > 0 && <table>
        <thead><tr><th>Código</th><th>Descrição</th><th>Qtde</th></tr></thead>
        <tbody>{data.items.map(item => <tr key={item.line}><td>{item.productCode ?? ''}</td><td>{item.description}</td><td>{item.quantity}</td></tr>)}</tbody>
      </table>}
      <div className="receipt-signature">Assinatura</div>
    </article>
  </div>
}

function Row({ userId, store, receipt, canCancel, onView }) {
  const cancellation = useCancelCustomerReceipt(userId, store.id)
  const notify = useToast()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const busy = cancellation.isPending

  async function cancel() {
    setError('')
    try {
      await cancellation.mutateAsync({ id: receipt.id, version: receipt.version })
      setConfirming(false)
      notify('Recibo cancelado.')
    } catch (err) { setError(err.message) }
  }

  return <li className="flow-card">
    <span className="flow-number"><b>{receipt.number}</b><small>Nº</small></span>
    <div className="flow-info">
      <strong>{receipt.customerName}{receipt.status === 'CANCELLED' && <StatusBadge negative>Cancelado</StatusBadge>}</strong>
      <span>{isoDate(receipt.issueDate)} · {paymentNames[receipt.paymentMethod]} · {deliveryNames[receipt.deliveryType]}</span>
      <span className="flow-money">{money(receipt.amount)} · {statusNames[receipt.status]}</span>
    </div>
    {!confirming && <div className="flow-actions">
      <button type="button" className="primary-button" aria-label={`Ver recibo ${receipt.number}`} onClick={() => onView(receipt.id)}>Ver / Imprimir</button>
      {canCancel && receipt.status === 'ISSUED' && <button type="button" className="secondary-button"
        aria-label={`Cancelar recibo ${receipt.number}`} onClick={() => setConfirming(true)}>Cancelar</button>}
    </div>}
    {confirming && <div className="flow-actions" role="group" aria-label={`Confirmar cancelamento do recibo ${receipt.number}`}>
      <button type="button" className="primary-button" disabled={busy} onClick={cancel}>{busy ? 'Cancelando...' : 'Confirmar cancelamento'}</button>
      <button type="button" className="secondary-button" disabled={busy} onClick={() => { setConfirming(false); setError('') }}>Voltar</button>
    </div>}
    {error && <div className="alert alert-error flow-card-extra" role="alert">{error}</div>}
  </li>
}

export default function CustomerReceiptsPanel({ userId, store }) {
  const canCancel = store.role === 'OWNER' || store.role === 'MANAGER'
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [creating, setCreating] = useState(false)
  const [viewing, setViewing] = useState(null)
  const notify = useToast()
  const receipts = useCustomerReceipts(userId, store.id, status, query, page)

  useEffect(() => {
    const next = search.trim()
    if (next === query) return undefined
    const timer = setTimeout(() => { setQuery(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, query])

  if (viewing) return <section className="receivables-panel" aria-label={`Recibo de ${store.name}`}>
    <Sheet userId={userId} store={store} id={viewing} onBack={() => setViewing(null)} /></section>

  return <section className="receivables-panel" aria-label={`Recibos de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">ATENDIMENTO</span><h2>Recibos</h2>
      <p>Recibos entregues ao cliente, numerados em sequência por loja.</p></div>
      <span className="team-icon"><Icon name="orders" size={28} /></span></div>
    <FlowToolbar>
      <FlowField label="Situação">
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
          <option value="">Todos</option>
          <option value="ISSUED">Emitidos</option>
          <option value="CANCELLED">Cancelados</option>
        </select></FlowField>
      <FlowField label="Buscar recibo">
        <input type="search" maxLength={60} value={search} placeholder="Nome do cliente ou número"
          onChange={event => setSearch(event.target.value)} /></FlowField>
      <button type="button" className="primary-button" onClick={() => setCreating(true)}>+ Novo recibo</button>
    </FlowToolbar>
    {receipts.isPending ? <p role="status">Carregando recibos...</p>
      : receipts.isError && !receipts.data ? <QueryError query={receipts} label="Não foi possível carregar os recibos" />
        : receipts.data.content.length === 0 ? <p className="flow-empty">Nenhum recibo nesta página.</p>
          : <ul className="flow-cards" aria-label="Recibos">{receipts.data.content.map(receipt =>
            <Row key={`${receipt.id}-${receipt.version}`} userId={userId} store={store} receipt={receipt}
              canCancel={canCancel} onView={setViewing} />)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas dos recibos">
      <button type="button" className="secondary-button" disabled={page === 0 || receipts.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!receipts.data?.hasNext || receipts.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
    {creating && <Modal title="Emitir recibo" onClose={() => setCreating(false)}>
      <NewReceipt userId={userId} store={store} onCreated={created => {
        notify(`Recibo ${created.number} emitido.`)
        setCreating(false)
        setViewing(created.id)
      }} /></Modal>}
  </section>
}
