import { useEffect, useState } from 'react'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import { useToast } from '../../components/toastContext'
import QueryError from '../../components/QueryError'
import { FlowField, FlowFooter, FlowToolbar, StatusBadge } from '../../components/flow'
import { fromCents, isoDate, money, plainDecimal, toCents } from '../payments/format'
import { useSuppliers } from '../suppliers/queries'
import { useCancelPayable, useCreatePayable, usePayables, usePayPayable } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'

const statusNames = { OPEN: 'Em aberto', PAID: 'Paga', CANCELLED: 'Cancelada' }
const emptyValues = { supplierId: '', description: '', category: '', documentNumber: '', total: '', installments: '1', firstDueDate: '', paidNow: false }
const today = () => new Date().toLocaleDateString('sv-SE')

function toValues(payload) {
  return { supplierId: payload.supplierId ?? '', description: payload.description, category: payload.category ?? '',
    documentNumber: payload.documentNumber ?? '', total: String(payload.total).replace('.', ','),
    installments: String(payload.installments), firstDueDate: payload.firstDueDate, paidNow: Boolean(payload.paidNow) }
}

function NewPayable({ userId, store, onCreated }) {
  const creation = useCreatePayable(userId, store.id)
  const [values, setValues] = useState(emptyValues)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [error, setError] = useState('')
  const pending = creation.pendingOperation
  const suppliers = useSuppliers(userId, store.id, term, 0)
  useUnsavedGuard(JSON.stringify(values) !== JSON.stringify(emptyValues))

  useEffect(() => {
    const next = search.trim()
    if (next === term) return undefined
    const timer = setTimeout(() => setTerm(next), 300)
    return () => clearTimeout(timer)
  }, [search, term])

  const shown = pending ? toValues(pending) : values
  const set = (name, value) => setValues(previous => ({ ...previous, [name]: value }))

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cents = toCents(values.total)
    const installments = Number(values.installments)
    if (!pending) {
      if (values.description.trim().length < 2) return setError('Informe a descrição com pelo menos 2 caracteres.')
      if (cents === null || cents <= 0n) return setError('Informe o valor com até duas casas decimais.')
      if (!Number.isInteger(installments) || installments < 1 || installments > 60) return setError('Parcelas devem ser de 1 a 60.')
      if (!values.firstDueDate) return setError('Informe o primeiro vencimento.')
      if (values.paidNow && installments !== 1) return setError('Pagamento imediato só vale para parcela única.')
    }
    try {
      const created = await creation.submit({
        ...(values.supplierId && { supplierId: values.supplierId }),
        description: values.description.trim(),
        ...(values.category.trim() && { category: values.category.trim() }),
        ...(values.documentNumber.trim() && { documentNumber: values.documentNumber.trim() }),
        total: plainDecimal(cents), installments, firstDueDate: values.firstDueDate, paidNow: values.paidNow,
      })
      setValues(emptyValues)
      onCreated(created)
    } catch (err) { setError(err.message) }
  }

  const typedTotal = toCents(shown.total)
  return <form className="flow-form" aria-label="Lançar conta a pagar" onSubmit={submit}>
    <p className="flow-hint">Compra a prazo ou despesa avulsa. Com várias parcelas, elas vencem de mês em mês a partir do primeiro vencimento.</p>
    <fieldset className="flow-fieldset" disabled={creation.sending || Boolean(pending)}>
      <div className="flow-section">
        <h3>Quem recebe</h3>
        <div className="flow-fields">
          <FlowField label="Buscar fornecedor">
            <input type="search" maxLength={100} value={search} placeholder="Opcional" onChange={event => setSearch(event.target.value)} /></FlowField>
          <FlowField label="Fornecedor">
            <select aria-label="Fornecedor" value={shown.supplierId} onChange={event => set('supplierId', event.target.value)}>
              <option value="">Sem fornecedor (despesa)</option>
              {(suppliers.data?.content ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></FlowField>
        </div>
      </div>
      <div className="flow-section">
        <h3>Sobre a conta</h3>
        <div className="flow-fields">
          <FlowField label="Descrição">
            <input required minLength={2} maxLength={120} value={shown.description} onChange={event => set('description', event.target.value)} /></FlowField>
          <FlowField label="Categoria">
            <input maxLength={40} value={shown.category} placeholder="Aluguel, energia..." onChange={event => set('category', event.target.value)} /></FlowField>
          <FlowField label="Documento">
            <input maxLength={30} value={shown.documentNumber} placeholder="Nº da nota ou boleto" onChange={event => set('documentNumber', event.target.value)} /></FlowField>
        </div>
      </div>
      <div className="flow-section">
        <h3>Valor e vencimento</h3>
        <div className="flow-fields three">
          <FlowField label="Valor total (R$)">
            <input inputMode="decimal" maxLength={13} value={shown.total} onChange={event => set('total', event.target.value)} /></FlowField>
          <FlowField label="Parcelas">
            <input inputMode="numeric" maxLength={2} value={shown.installments} onChange={event => set('installments', event.target.value)} /></FlowField>
          <FlowField label="Primeiro vencimento">
            <input type="date" value={shown.firstDueDate} onChange={event => set('firstDueDate', event.target.value)} /></FlowField>
        </div>
        <label className="flow-check"><input type="checkbox" checked={shown.paidNow}
          onChange={event => set('paidNow', event.target.checked)} />Já foi paga (parcela única)</label>
      </div>
    </fieldset>
    {pending && <p className="flow-hint" role="status">Há um lançamento aguardando confirmação. Confirme o mesmo envio para evitar duplicação.</p>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <FlowFooter summary="Valor da conta" total={typedTotal === null ? 'R$ 0,00' : fromCents(typedTotal)}>
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Lançando...'
        : pending ? 'Confirmar mesmo lançamento' : 'Lançar conta'}</button>
    </FlowFooter>
  </form>
}

function Row({ userId, store, payable }) {
  const payment = usePayPayable(userId, store.id)
  const cancellation = useCancelPayable(userId, store.id)
  const notify = useToast()
  const [paying, setPaying] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const overdue = payable.status === 'OPEN' && payable.dueDate < today()
  const busy = payment.isPending || cancellation.isPending

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cents = amount.trim() ? toCents(amount) : null
    if (amount.trim() && cents === null) return setError('Informe o valor pago com até duas casas decimais.')
    try {
      await payment.mutateAsync({ id: payable.id, version: payable.version, ...(cents !== null && { paidAmount: plainDecimal(cents) }) })
      setPaying(false)
      setAmount('')
      notify('Baixa registrada com sucesso.')
    } catch (err) { setError(err.message) }
  }

  async function cancel() {
    setError('')
    try {
      await cancellation.mutateAsync({ id: payable.id, version: payable.version })
      notify('Conta cancelada.')
    } catch (err) { setError(err.message) }
  }

  const title = payable.supplierName ? `${payable.description} · ${payable.supplierName}` : payable.description
  const [, month, day] = String(payable.dueDate).split('-')
  const monthName = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'][Number(month) - 1]
  return <li className="flow-card flow-due">
    <span className={`flow-number flow-date${overdue ? ' late' : ''}`}><b>{day}</b><small>{monthName}</small></span>
    <div className="flow-info">
      <strong>{title}{overdue && <StatusBadge negative>Vencida</StatusBadge>}</strong>
      <span>{payable.installments > 1 && `Parcela ${payable.installment}/${payable.installments} · `}vence em {isoDate(payable.dueDate)}
        {payable.category && ` · ${payable.category}`}{payable.documentNumber && ` · Doc. ${payable.documentNumber}`}</span>
      <span className="flow-money">{money(payable.amount)} · {statusNames[payable.status]}
        {payable.status === 'PAID' && ` · pago ${money(payable.paidAmount)}`}</span>
    </div>
    {payable.status === 'OPEN' && !paying && <div className="flow-actions">
      <button type="button" className="primary-button" aria-label={`Dar baixa em ${payable.description} parcela ${payable.installment}`}
        disabled={busy} onClick={() => setPaying(true)}>Dar baixa</button>
      <button type="button" className="secondary-button" aria-label={`Cancelar ${payable.description} parcela ${payable.installment}`}
        disabled={busy} onClick={cancel}>Cancelar</button>
    </div>}
    {paying && <form onSubmit={submit} className="flow-card-extra flow-pay" aria-label="Dar baixa">
      <FlowField label="Valor pago (R$)"><input inputMode="decimal" maxLength={13} placeholder={String(payable.amount).replace('.', ',')}
        value={amount} onChange={event => setAmount(event.target.value)} /></FlowField>
      <div className="flow-actions">
        <button type="submit" className="primary-button" disabled={busy}>{payment.isPending ? 'Registrando...' : 'Confirmar pagamento'}</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => { setPaying(false); setError('') }}>Voltar</button>
      </div>
    </form>}
    {error && <div className="alert alert-error flow-card-extra" role="alert">{error}</div>}
  </li>
}

export default function PayablesPanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const [status, setStatus] = useState('OPEN')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [creating, setCreating] = useState(false)
  const notify = useToast()
  const payables = usePayables(userId, store.id, status, query, page, canWrite)

  useEffect(() => {
    const next = search.trim()
    if (next === query) return undefined
    const timer = setTimeout(() => { setQuery(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, query])

  if (!canWrite) {
    return <section className="receivables-panel" aria-label={`Contas a pagar de ${store.name}`}>
      <div className="catalog-heading"><div><span className="section-eyebrow">COMPRAS E DESPESAS</span><h2>Contas a pagar</h2>
        <p>Somente proprietário e gerente consultam e movimentam as contas a pagar.</p></div></div>
    </section>
  }

  return <section className="receivables-panel" aria-label={`Contas a pagar de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">COMPRAS E DESPESAS</span><h2>Contas a pagar</h2>
      <p>Compras a prazo de fornecedores e despesas da loja, em ordem de vencimento.</p></div>
      <span className="team-icon"><Icon name="orders" size={28} /></span></div>
    <FlowToolbar>
      <FlowField label="Situação">
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
          <option value="OPEN">Em aberto</option>
          <option value="PAID">Pagas</option>
          <option value="CANCELLED">Canceladas</option>
          <option value="">Todas</option>
        </select></FlowField>
      <FlowField label="Buscar conta">
        <input type="search" maxLength={60} value={search} placeholder="Descrição, documento ou fornecedor"
          onChange={event => setSearch(event.target.value)} /></FlowField>
      <button type="button" className="primary-button" onClick={() => setCreating(true)}>+ Lançar conta</button>
    </FlowToolbar>
    {payables.isPending ? <p role="status">Carregando contas a pagar...</p>
      : payables.isError && !payables.data ? <QueryError query={payables} label="Não foi possível carregar as contas a pagar" />
        : payables.data.content.length === 0 ? <p className="flow-empty">Nenhuma conta nesta página.</p>
          : <ul className="flow-cards" aria-label="Contas a pagar">{payables.data.content.map(payable =>
            <Row key={`${payable.id}-${payable.version}`} userId={userId} store={store} payable={payable} />)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das contas a pagar">
      <button type="button" className="secondary-button" disabled={page === 0 || payables.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!payables.data?.hasNext || payables.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
    {creating && <Modal title="Lançar conta a pagar" onClose={() => setCreating(false)}>
      <NewPayable userId={userId} store={store} onCreated={created => {
        notify(created.length > 1 ? `${created.length} parcelas lançadas.` : 'Conta lançada.')
        setCreating(false)
      }} /></Modal>}
  </section>
}
