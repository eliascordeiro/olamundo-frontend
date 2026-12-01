import { useState } from 'react'
import QueryError from '../../components/QueryError'
import { fromCents, isoDate, kindNames, money, plainDecimal, serverCents, toCents } from './format'
import { useOrderPayments, usePaymentMethods, useReplacePayments } from './queries'
import './payments.css'

const emptyRow = { methodId: '', amount: '', installments: '1', firstDueDate: '', proposal: '', authorizationCode: '' }
const fromServer = payment => ({
  methodId: payment.methodId, amount: String(payment.amount).replace('.', ','), installments: String(payment.installments),
  firstDueDate: payment.firstDueDate ?? '', proposal: payment.proposal ?? '', authorizationCode: payment.authorizationCode ?? '',
})

function PaymentsEditor({ userId, store, orderId, total, saved, methods }) {
  const mutation = useReplacePayments(userId, store.id, orderId)
  const [rows, setRows] = useState(saved.map(fromServer))
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const methodOf = id => methods.find(method => method.id === id)
  const paid = rows.reduce((sum, row) => sum + (toCents(row.amount) ?? 0n), 0n)
  const remaining = serverCents(total) - paid

  function change(index, patch) {
    setNotice('')
    setRows(previous => previous.map((row, position) => position === index ? { ...row, ...patch } : row))
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    setNotice('')
    const payments = []
    for (const [index, row] of rows.entries()) {
      const method = methodOf(row.methodId)
      const cents = toCents(row.amount)
      if (!method || cents === null || cents === 0n) {
        setError(`Pagamento ${index + 1}: escolha a forma e informe um valor maior que zero, com até duas casas decimais.`)
        return
      }
      if (method.kind === 'RECEIVABLE' && !row.firstDueDate) {
        setError(`Pagamento ${index + 1}: informe o primeiro vencimento.`)
        return
      }
      payments.push({
        methodId: method.id, amount: plainDecimal(cents),
        installments: Number(row.installments) || 1,
        ...(method.kind === 'RECEIVABLE' && { firstDueDate: row.firstDueDate }),
        ...(row.proposal.trim() && { proposal: row.proposal.trim() }),
        ...(row.authorizationCode.trim() && { authorizationCode: row.authorizationCode.trim() }),
      })
    }
    if (paid > serverCents(total)) {
      setError('A soma dos pagamentos excede o total do pedido.')
      return
    }
    try {
      await mutation.mutateAsync(payments)
      setNotice('Pagamentos salvos. Eles precisam fechar com o total para confirmar o pedido.')
    } catch (err) { setError(err.message) }
  }

  return <form className="payments-editor" onSubmit={submit} aria-label="Pagamentos do pedido">
    <h4>Pagamentos</h4>
    <fieldset disabled={mutation.isPending}>
      {rows.length === 0 && <p className="catalog-hint">Nenhum pagamento registrado. Sem pagamentos o pedido pode ser confirmado, mas
        o recebimento não será controlado.</p>}
      {rows.map((row, index) => {
        const method = methodOf(row.methodId)
        const number = index + 1
        return <div key={index} className="payment-row">
          <label>Forma de pagamento {number}
            <select value={row.methodId} onChange={event => change(index, { methodId: event.target.value, installments: '1' })}>
              <option value="">Escolha</option>
              {methods.filter(item => item.active || item.id === row.methodId).map(item =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
          <label>Valor {number} (R$)<input inputMode="decimal" maxLength={13} value={row.amount}
            onChange={event => change(index, { amount: event.target.value })} /></label>
          {method && method.maxInstallments > 1 && <label>Parcelas {number}
            <input type="number" min={1} max={method.maxInstallments} value={row.installments}
              onChange={event => change(index, { installments: event.target.value })} /></label>}
          {method?.kind === 'RECEIVABLE' && <label>Primeiro vencimento {number}
            <input type="date" value={row.firstDueDate} onChange={event => change(index, { firstDueDate: event.target.value })} /></label>}
          {method?.kind === 'FINANCER' && <>
            <label>Proposta {number}<input maxLength={20} value={row.proposal}
              onChange={event => change(index, { proposal: event.target.value })} /></label>
            <label>Autorização {number}<input maxLength={20} value={row.authorizationCode}
              onChange={event => change(index, { authorizationCode: event.target.value })} /></label>
          </>}
          {method && <span className="catalog-hint">{kindNames[method.kind]}{method.kind === 'RECEIVABLE' && ' · gera contas a receber ao confirmar'}</span>}
          <button type="button" className="secondary-button" aria-label={`Remover pagamento ${number}`}
            onClick={() => { setNotice(''); setRows(previous => previous.filter((_, position) => position !== index)) }}>Remover</button>
        </div>
      })}
      <div className="order-actions">
        <button type="button" className="secondary-button" disabled={rows.length >= 10}
          onClick={() => { setNotice(''); setRows(previous => [...previous, { ...emptyRow }]) }}>Adicionar pagamento</button>
        <button type="submit" className="primary-button">{mutation.isPending ? 'Salvando pagamentos...' : 'Salvar pagamentos'}</button>
      </div>
    </fieldset>
    <p className="payments-balance" role="status">Pago: <strong>{fromCents(paid)}</strong> · {remaining === 0n
      ? 'Fecha com o total.' : remaining > 0n ? `Falta ${fromCents(remaining)}.` : `Excede em ${fromCents(-remaining)}.`}</p>
    {notice && <div className="alert alert-success" role="status">{notice}</div>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
  </form>
}

export default function PaymentsSection({ userId, store, order }) {
  const { summary } = order
  const payments = useOrderPayments(userId, store.id, summary.id)
  const methods = usePaymentMethods(userId, store.id)
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER' || summary.createdBy === userId
  if (payments.isPending || methods.isPending) return <p role="status">Carregando pagamentos...</p>
  if (payments.isError) return <QueryError query={payments} label="Não foi possível carregar os pagamentos" />
  if (methods.isError) return <QueryError query={methods} label="Não foi possível carregar as formas de pagamento" />

  if (!canWrite || summary.status !== 'DRAFT') {
    return <section className="payments-readonly" aria-label="Pagamentos do pedido">
      <h4>Pagamentos</h4>
      {payments.data.length === 0 ? <p className="catalog-hint">Nenhum pagamento registrado neste pedido.</p>
        : <ul>{payments.data.map(payment => <li key={payment.id}>
          <strong>{payment.methodName}</strong> · {money(payment.amount)}
          {payment.installments > 1 && ` em ${payment.installments}x`}
          {payment.firstDueDate && ` · 1º vencimento ${isoDate(payment.firstDueDate)}`}
          {payment.proposal && ` · Proposta ${payment.proposal}`}
          {payment.authorizationCode && ` · Autorização ${payment.authorizationCode}`}
        </li>)}</ul>}
    </section>
  }
  return <PaymentsEditor key={summary.id} userId={userId} store={store} orderId={summary.id} total={summary.total}
    saved={payments.data} methods={methods.data} />
}
