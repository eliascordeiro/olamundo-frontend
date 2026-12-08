import { useState } from 'react'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField, FlowToolbar, StatusBadge } from '../../components/flow'
import { isoDate, money, toCents, plainDecimal } from './format'
import { usePayReceivable, useReceivables } from './queries'
import './payments.css'

const statusNames = { OPEN: 'Em aberto', PAID: 'Recebida', CANCELLED: 'Cancelada' }

function Row({ userId, store, receivable, canWrite }) {
  const payment = usePayReceivable(userId, store.id)
  const notify = useToast()
  const [paying, setPaying] = useState(false)
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE'))
  const overdue = receivable.status === 'OPEN' && receivable.dueDate < today

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cents = amount.trim() ? toCents(amount) : null
    if (amount.trim() && cents === null) {
      setError('Informe o valor recebido com até duas casas decimais.')
      return
    }
    try {
      await payment.mutateAsync({ id: receivable.id, version: receivable.version, ...(cents !== null && { paidAmount: plainDecimal(cents) }) })
      setPaying(false)
      setAmount('')
      notify('Baixa registrada com sucesso.')
    } catch (err) { setError(err.message) }
  }

  const [, month, day] = String(receivable.dueDate).split('-')
  const monthName = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'][Number(month) - 1]
  return <li className="flow-card flow-due">
    <span className={`flow-number flow-date${overdue ? ' late' : ''}`}><b>{day}</b><small>{monthName}</small></span>
    <div className="flow-info">
      <strong>{receivable.customerName}{overdue && <StatusBadge negative>Vencida</StatusBadge>}</strong>
      <span>Parcela {receivable.installment}/{receivable.installments} · vence em {isoDate(receivable.dueDate)}</span>
      <span className="flow-money">{money(receivable.amount)} · {statusNames[receivable.status]}
        {receivable.status === 'PAID' && ` · recebido ${money(receivable.paidAmount)}`}</span>
    </div>
    {canWrite && receivable.status === 'OPEN' && !paying && <div className="flow-actions"><button type="button" className="primary-button"
      aria-label={`Dar baixa na parcela ${receivable.installment} de ${receivable.customerName}`}
      onClick={() => setPaying(true)}>Dar baixa</button></div>}
    {paying && <form onSubmit={submit} className="flow-card-extra flow-pay" aria-label="Dar baixa">
      <FlowField label="Valor recebido (R$)"><input inputMode="decimal" maxLength={13} placeholder={String(receivable.amount).replace('.', ',')}
        value={amount} onChange={event => setAmount(event.target.value)} /></FlowField>
      <div className="flow-actions">
        <button type="submit" className="primary-button" disabled={payment.isPending}>
          {payment.isPending ? 'Registrando...' : 'Confirmar recebimento'}</button>
        <button type="button" className="secondary-button" disabled={payment.isPending}
          onClick={() => { setPaying(false); setError('') }}>Cancelar</button>
      </div>
      {error && <div className="alert alert-error" role="alert" style={{ flexBasis: '100%' }}>{error}</div>}
    </form>}
  </li>
}

export default function ReceivablesPanel({ userId, store }) {
  const [status, setStatus] = useState('OPEN')
  const [page, setPage] = useState(0)
  const receivables = useReceivables(userId, store.id, status, page)
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'

  return <section className="receivables-panel" aria-label={`Contas a receber de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">CARNÊ E CHEQUE PRÓPRIOS</span><h2>Contas a receber</h2>
        <p>Parcelas geradas ao confirmar vendas no carnê ou cheque da loja, em ordem de vencimento.</p></div>
    </div>
    <FlowToolbar>
      <FlowField label="Situação">
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
          <option value="OPEN">Em aberto</option>
          <option value="PAID">Recebidas</option>
          <option value="CANCELLED">Canceladas</option>
          <option value="">Todas</option>
        </select></FlowField>
    </FlowToolbar>
    {receivables.isPending ? <p role="status">Carregando contas a receber...</p>
      : receivables.isError ? <QueryError query={receivables} label="Não foi possível carregar as contas a receber" />
        : receivables.data.content.length === 0 ? <p className="flow-empty">Nenhuma conta nesta página.</p>
          : <ul className="flow-cards" aria-label="Contas a receber">{receivables.data.content.map(receivable =>
            <Row key={`${receivable.id}-${receivable.version}`} userId={userId} store={store} receivable={receivable}
              canWrite={canWrite} />)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das contas a receber">
      <button type="button" className="secondary-button" disabled={page === 0 || receivables.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button"
        disabled={receivables.isError || !receivables.data?.hasNext || receivables.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
  </section>
}
