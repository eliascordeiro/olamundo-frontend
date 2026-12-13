import { useState } from 'react'
import Icon from '../../components/Icon'
import { useToast } from '../../components/toastContext'
import QueryError from '../../components/QueryError'
import { FlowField, FlowToolbar, StatusBadge } from '../../components/flow'
import { money, plainDecimal, toCents } from '../payments/format'
import { useCancelDailyExpense, useCreateDailyExpense, useDailyExpenses } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'
import './expenses.css'

const today = () => new Date().toLocaleDateString('sv-SE')

function QuickEntry({ userId, store, date }) {
  const creation = useCreateDailyExpense(userId, store.id)
  const notify = useToast()
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [error, setError] = useState('')
  const pending = creation.pendingOperation
  const shownDescription = pending ? pending.description : description
  const shownAmount = pending ? String(pending.amount).replace('.', ',') : amount

  async function submit(event) {
    event.preventDefault()
    setError('')
    const cents = toCents(amount)
    if (!pending) {
      if (description.trim().length < 2) return setError('Informe a descrição com pelo menos 2 caracteres.')
      if (cents === null || cents <= 0n) return setError('Informe o valor com até duas casas decimais.')
    }
    try {
      await creation.submit({ expenseDate: date, description: description.trim(), amount: plainDecimal(cents ?? 0n) })
      setDescription('')
      setAmount('')
      notify('Despesa lançada.')
    } catch (err) { setError(err.message) }
  }

  return <form className="flow-form expense-entry" aria-label="Lançar despesa" onSubmit={submit}>
    <fieldset className="flow-fieldset" disabled={creation.sending || Boolean(pending)}>
      <div className="flow-fields expense-fields">
        <FlowField label="Descrição">
          <input required minLength={2} maxLength={120} value={shownDescription} placeholder="Ex.: almoço, combustível"
            onChange={event => setDescription(event.target.value)} /></FlowField>
        <FlowField label="Valor (R$)">
          <input inputMode="decimal" maxLength={13} value={shownAmount} onChange={event => setAmount(event.target.value)} /></FlowField>
        <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Lançando...'
          : pending ? 'Confirmar mesmo lançamento' : 'Lançar'}</button>
      </div>
    </fieldset>
    {pending && <p className="flow-hint" role="status">Há um lançamento aguardando confirmação. Confirme o mesmo envio para evitar duplicação.</p>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
  </form>
}

function Row({ userId, store, expense }) {
  const cancellation = useCancelDailyExpense(userId, store.id)
  const notify = useToast()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')
  const cancelled = expense.status === 'CANCELLED'

  async function cancel() {
    setError('')
    try {
      await cancellation.mutateAsync({ id: expense.id, version: expense.version })
      setConfirming(false)
      notify('Despesa cancelada.')
    } catch (err) { setError(err.message) }
  }

  return <li className={`flow-card expense-row${cancelled ? ' expense-cancelled' : ''}`}>
    <div className="flow-info">
      <strong className="expense-description">{expense.description}{cancelled && <StatusBadge negative>Cancelada</StatusBadge>}</strong>
      <span className="flow-money expense-amount">{money(expense.amount)}</span>
    </div>
    {!cancelled && !confirming && <div className="flow-actions">
      <button type="button" className="secondary-button" aria-label={`Cancelar despesa ${expense.description}`}
        onClick={() => setConfirming(true)}>Cancelar</button>
    </div>}
    {confirming && <div className="flow-actions" role="group" aria-label={`Confirmar cancelamento de ${expense.description}`}>
      <button type="button" className="primary-button" disabled={cancellation.isPending}
        onClick={cancel}>{cancellation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}</button>
      <button type="button" className="secondary-button" disabled={cancellation.isPending}
        onClick={() => { setConfirming(false); setError('') }}>Voltar</button>
    </div>}
    {error && <div className="alert alert-error flow-card-extra" role="alert">{error}</div>}
  </li>
}

export default function ExpensesPanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const [date, setDate] = useState(today)
  const expenses = useDailyExpenses(userId, store.id, date, canWrite)

  if (!canWrite) {
    return <section className="receivables-panel" aria-label={`Despesas diárias de ${store.name}`}>
      <div className="catalog-heading"><div><span className="section-eyebrow">CAIXA E DESPESAS</span><h2>Despesas diárias</h2>
        <p>Somente proprietário e gerente consultam e lançam as despesas diárias.</p></div></div>
    </section>
  }

  return <section className="receivables-panel" aria-label={`Despesas diárias de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">CAIXA E DESPESAS</span><h2>Despesas diárias</h2>
      <p>Lance as pequenas despesas do dia, uma após a outra.</p></div>
      <span className="team-icon"><Icon name="orders" size={28} /></span></div>
    <FlowToolbar>
      <FlowField label="Data">
        <input type="date" value={date} onChange={event => event.target.value && setDate(event.target.value)} /></FlowField>
    </FlowToolbar>
    <QuickEntry key={date} userId={userId} store={store} date={date} />
    {expenses.isPending ? <p role="status">Carregando despesas...</p>
      : expenses.isError && !expenses.data ? <QueryError query={expenses} label="Não foi possível carregar as despesas" />
        : <>
          <p className="expense-total flow-money" aria-label="Total do dia">Total do dia: <strong>{money(expenses.data.total)}</strong></p>
          {expenses.data.items.length === 0 ? <p className="flow-empty">Nenhuma despesa neste dia.</p>
            : <ul className="flow-cards" aria-label="Despesas do dia">{expenses.data.items.map(expense =>
              <Row key={`${expense.id}-${expense.version}`} userId={userId} store={store} expense={expense} />)}</ul>}
        </>}
  </section>
}
