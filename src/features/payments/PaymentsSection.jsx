import { useEffect, useRef, useState } from 'react'
import QueryError from '../../components/QueryError'
import { describePlan, installmentPlan } from './financing'
import { fromCents, isoDate, kindNames, money, plainDecimal, serverCents, toCents } from './format'
import { useFinancingRates, useOrderPayments, usePaymentMethods, useReplacePayments } from './queries'
import './payments.css'

const emptyRow = { methodId: '', amount: '', installments: '1', firstDueDate: '', proposal: '', authorizationCode: '', firstPaymentDays: '', auto: false }
const amountText = cents => cents > 0n ? plainDecimal(cents).replace('.', ',') : ''
const sumOf = list => list.reduce((sum, row) => sum + (toCents(row.amount) ?? 0n), 0n)
// Linhas "auto" guardam o saldo: so a ultima pode ser auto e acompanha o que falta ate o usuario digitar nela.
const snapshot = list => JSON.stringify(list.map(row => [row.methodId, String(toCents(row.amount) ?? ''), row.installments,
  row.firstDueDate, row.firstPaymentDays, row.proposal, row.authorizationCode]))
const fromServer = payment => ({
  methodId: payment.methodId, amount: String(payment.amount).replace('.', ','), installments: String(payment.installments),
  firstDueDate: payment.firstDueDate ?? '', proposal: payment.proposal ?? '', authorizationCode: payment.authorizationCode ?? '',
  firstPaymentDays: payment.firstPaymentDays == null ? '' : String(payment.firstPaymentDays), auto: false,
})

// So aparece para formas com tabela de taxas: escolhe o prazo e mostra o que o cliente paga.
function RateFields({ userId, store, method, row, number, change }) {
  const query = useFinancingRates(userId, store.id, method.id)
  const rates = query.data ?? []
  const days = [...new Set(rates.map(rate => rate.firstPaymentDays))].sort((a, b) => a - b)
  useEffect(() => {
    if (days.length > 0 && !days.includes(Number(row.firstPaymentDays))) change({ firstPaymentDays: String(days[0]) })
  })
  if (rates.length === 0) return null
  const cents = toCents(row.amount)
  const rate = rates.find(item => String(item.firstPaymentDays) === row.firstPaymentDays && String(item.installments) === row.installments)
  const plan = rate && cents && cents > 0n ? installmentPlan(rate, cents) : null
  return <>
    <label>Prazo da 1ª parcela {number}
      <select value={row.firstPaymentDays} onChange={event => change({ firstPaymentDays: event.target.value })}>
        {days.map(value => <option key={value} value={value}>{value} dias</option>)}
      </select></label>
    <span className="catalog-hint" role="status">{plan ? `Cliente paga ${describePlan(plan)}`
      : `Sem taxa cadastrada para ${row.installments} parcela(s) neste prazo.`}</span>
  </>
}

function PaymentsEditor({ userId, store, orderId, total, saved, methods }) {
  const mutation = useReplacePayments(userId, store.id, orderId)
  const totalCents = serverCents(total)
  // Sem pagamentos salvos, o primeiro ja vem com o valor cheio da venda e com a forma padrao da empresa (se houver).
  const [rows, setRows] = useState(() => {
    if (saved.length > 0) return saved.map(fromServer)
    if (totalCents <= 0n) return []
    const preferred = methods.find(method => method.active && method.defaultMethod)
    return [{ ...emptyRow, methodId: preferred?.id ?? '', amount: amountText(totalCents), auto: true }]
  })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showIssues, setShowIssues] = useState(false)
  const formRef = useRef(null)
  const methodOf = id => methods.find(method => method.id === id)
  // Linha sugerida (auto) sem forma escolhida nao e salva; linha sem forma nunca conta como paga.
  const isDraftSuggestion = row => row.auto && !row.methodId
  const paid = sumOf(rows.filter(row => row.methodId))
  const lastCounted = rows.reduce((found, row, position) => row.methodId ? position : found, -1)

  // O que falta para a linha poder ser salva; vazio quando esta completa.
  function issueOf(row) {
    const method = methodOf(row.methodId)
    if (!method) return 'Escolha a forma de pagamento.'
    const cents = toCents(row.amount)
    if (cents === null || cents === 0n) return 'Informe um valor maior que zero, com até duas casas decimais.'
    const installments = Number(row.installments)
    if (!Number.isInteger(installments) || installments < 1 || installments > method.maxInstallments) return `Parcelas de 1 a ${method.maxInstallments}.`
    if (method.kind === 'RECEIVABLE' && !row.firstDueDate) return 'Informe o primeiro vencimento.'
    return ''
  }

  // Marca os problemas nas linhas e leva o foco ao primeiro campo invalido.
  function reveal(index, mode) {
    setShowIssues(mode)
    requestAnimationFrame(() => formRef.current?.querySelector(`[data-row="${index}"] [aria-invalid="true"]`)?.focus())
  }
  const remaining = totalCents - paid
  const dirty = snapshot(rows.filter(row => row.methodId)) !== snapshot(saved.map(fromServer))
  const percent = totalCents > 0n ? Number(paid > totalCents ? 100n : paid * 100n / totalCents) : 0

  const rebalance = list => {
    const last = list.length - 1
    if (last < 0 || !list[last].auto) return list
    return list.map((row, index) => index === last ? { ...row, amount: amountText(totalCents - sumOf(list.slice(0, last))) } : row)
  }

  // Ao sair do campo de valor: formata e distribui o que falta na linha seguinte. Se o foco foi para um botao
  // (ex.: Salvar), nao cria linha nova: o layout deslocaria o botao e o clique se perderia.
  function commit(index, nextFocus) {
    const mayAppend = !nextFocus || ['INPUT', 'SELECT', 'TEXTAREA'].includes(nextFocus.tagName)
    setRows(previous => {
      let list = previous.map((row, position) => {
        const cents = position === index ? toCents(row.amount) : null
        return cents !== null && cents > 0n ? { ...row, amount: amountText(cents) } : row
      })
      const rest = totalCents - sumOf(list)
      if (mayAppend && (toCents(list[index].amount) ?? 0n) > 0n && index === list.length - 1 && rest > 0n && list.length < 10) {
        list = [...list, { ...emptyRow, amount: amountText(rest), auto: true }]
      }
      return rebalance(list)
    })
  }

  function addRow() {
    setNotice('')
    setError('')
    const incomplete = rows.findIndex(row => issueOf(row))
    if (incomplete >= 0) {
      setError(`Complete o pagamento ${incomplete + 1} antes de adicionar outro.`)
      reveal(incomplete, 'add')
      return
    }
    if (remaining <= 0n) {
      setError(remaining === 0n ? 'O total da venda já está coberto. Ajuste um valor se precisar dividir em mais formas.'
        : 'Os pagamentos já excedem o total. Ajuste os valores antes de adicionar outro.')
      return
    }
    setShowIssues(false)
    setRows(previous => [...previous.map(row => ({ ...row, auto: false })), { ...emptyRow, amount: amountText(totalCents - sumOf(previous)), auto: true }])
  }

  function removeRow(index) {
    setNotice('')
    setRows(previous => rebalance(previous.filter((_, position) => position !== index)))
  }

  function fillRemaining(index) {
    setNotice('')
    setRows(previous => previous.map((row, position) => position === index
      ? { ...row, amount: amountText(totalCents - sumOf(previous.filter((_, other) => other !== position))), auto: false } : row))
  }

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
      if (isDraftSuggestion(row)) continue
      const problem = issueOf(row)
      if (problem) {
        setError(`Pagamento ${index + 1}: ${problem[0].toLowerCase()}${problem.slice(1)}`)
        reveal(index, 'save')
        return
      }
      const method = methodOf(row.methodId)
      const cents = toCents(row.amount)
      payments.push({
        methodId: method.id, amount: plainDecimal(cents),
        installments: Number(row.installments) || 1,
        ...(method.kind === 'RECEIVABLE' && { firstDueDate: row.firstDueDate }),
        ...(row.firstPaymentDays !== '' && { firstPaymentDays: Number(row.firstPaymentDays) }),
        ...(row.proposal.trim() && { proposal: row.proposal.trim() }),
        ...(row.authorizationCode.trim() && { authorizationCode: row.authorizationCode.trim() }),
      })
    }
    if (paid > totalCents) {
      setError('A soma dos pagamentos excede o total da venda.')
      return
    }
    try {
      await mutation.mutateAsync(payments)
      setRows(previous => previous.map(row => ({ ...row, auto: false })))
      setNotice('Pagamentos salvos. Eles precisam fechar com o total para confirmar a venda.')
    } catch (err) { setError(err.message) }
  }

  return <form className="payments-editor" onSubmit={submit} aria-label="Pagamentos da venda" ref={formRef}>
    <h4>Pagamentos</h4>
    <fieldset disabled={mutation.isPending}>
      {rows.length === 0 && <p className="catalog-hint">Nenhum pagamento registrado. Sem pagamentos a venda pode ser confirmado, mas
        o recebimento não será controlado.</p>}
      {rows.map((row, index) => {
        const method = methodOf(row.methodId)
        const number = index + 1
        const issue = showIssues === 'add' || (showIssues && !isDraftSuggestion(row)) ? issueOf(row) : ''
        const noMethod = issue === 'Escolha a forma de pagamento.'
        const badAmount = issue.startsWith('Informe um valor')
        return <div key={index} className={`payment-row${issue ? ' invalid' : ''}`} data-row={index}>
          <label>Forma de pagamento {number}
            <select value={row.methodId} aria-invalid={noMethod || undefined}
              onChange={event => change(index, { methodId: event.target.value, installments: '1', firstPaymentDays: '' })}>
              <option value="">Escolha</option>
              {methods.filter(item => item.active || item.id === row.methodId).map(item =>
                <option key={item.id} value={item.id}>{item.name}</option>)}
            </select></label>
          <div className="payment-amount">
            <label>Valor {number} (R$)<input inputMode="decimal" maxLength={13} value={row.amount} aria-invalid={badAmount || undefined}
              onChange={event => change(index, { amount: event.target.value, auto: false })} onBlur={event => commit(index, event.relatedTarget)} /></label>
            {index === lastCounted && remaining !== 0n && (toCents(row.amount) ?? 0n) + remaining > 0n && <button type="button" className="inline-button"
              aria-label={`Preencher o restante no pagamento ${number}`} onClick={() => fillRemaining(index)}>
              {remaining > 0n ? `+ ${fromCents(remaining)} (restante)` : `Ajustar para ${amountText((toCents(row.amount) ?? 0n) + remaining)}`}</button>}
          </div>
          {method && method.maxInstallments > 1 && <label>Parcelas {number}
            <input type="number" min={1} max={method.maxInstallments} value={row.installments} aria-invalid={issue.startsWith('Parcelas') || undefined}
              onChange={event => change(index, { installments: event.target.value })} /></label>}
          {method?.kind === 'RECEIVABLE' && <label>Primeiro vencimento {number}
            <input type="date" value={row.firstDueDate} aria-invalid={issue === 'Informe o primeiro vencimento.' || undefined}
              onChange={event => change(index, { firstDueDate: event.target.value })} /></label>}
          {method && method.kind !== 'IMMEDIATE' && <RateFields userId={userId} store={store} method={method} row={row} number={number}
            change={patch => change(index, patch)} />}
          {method?.kind === 'FINANCER' && <>
            <label>Proposta {number}<input maxLength={20} value={row.proposal}
              onChange={event => change(index, { proposal: event.target.value })} /></label>
            <label>Autorização {number}<input maxLength={20} value={row.authorizationCode}
              onChange={event => change(index, { authorizationCode: event.target.value })} /></label>
          </>}
          {method && <span className={`catalog-hint${method.kind === 'RECEIVABLE' ? ' payment-note' : ''}`}>{kindNames[method.kind]}{method.kind === 'RECEIVABLE' && ' · gera contas a receber ao confirmar'}</span>}
          <button type="button" className="secondary-button" aria-label={`Remover pagamento ${number}`}
            onClick={() => removeRow(index)}>Remover</button>
          {issue && <p className="payment-issue">{issue}</p>}
        </div>
      })}
      <div className="order-actions">
        <button type="button" className="secondary-button" disabled={rows.length >= 10}
          onClick={addRow}>Adicionar pagamento</button>
        <button type="submit" className="primary-button">{mutation.isPending ? 'Salvando pagamentos...' : 'Salvar pagamentos'}</button>
        {dirty && <span className="payments-dirty" role="status">Alterações não salvas</span>}
      </div>
    </fieldset>
    <div className={`payments-meter ${remaining === 0n ? 'ok' : remaining > 0n ? 'short' : 'over'}`} aria-hidden="true"><span style={{ width: `${percent}%` }} /></div>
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
    return <section className="payments-readonly" aria-label="Pagamentos da venda">
      <h4>Pagamentos</h4>
      {payments.data.length === 0 ? <p className="catalog-hint">Nenhum pagamento registrado nesta venda.</p>
        : <ul>{payments.data.map(payment => <li key={payment.id}>
          <strong>{payment.methodName}</strong> · {money(payment.amount)}
          {payment.installments > 1 && ` em ${payment.installments}x`}
          {payment.firstDueDate && ` · 1º vencimento ${isoDate(payment.firstDueDate)}`}
          {payment.proposal && ` · Proposta ${payment.proposal}`}
          {payment.customerTotal && ` · Cliente paga ${payment.installments}x ${money(payment.installmentAmount)} (total ${money(payment.customerTotal)})`}
          {payment.authorizationCode && ` · Autorização ${payment.authorizationCode}`}
        </li>)}</ul>}
    </section>
  }
  return <PaymentsEditor key={summary.id} userId={userId} store={store} orderId={summary.id} total={summary.total}
    saved={payments.data} methods={methods.data} />
}
