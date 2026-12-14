import { useState } from 'react'
import Icon from '../../components/Icon'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField, FlowFooter, FlowToolbar, StatusBadge } from '../../components/flow'
import { describePlan, factorUnits, installmentPlan } from './financing'
import { kindNames, plainDecimal, toCents } from './format'
import { useCreatePaymentMethod, useFinancingRates, usePaymentMethods, useSaveFinancingRates, useSetDefaultPaymentMethod, useUpdatePaymentMethod } from './queries'
import './payments.css'
import '../customers/customers.css'

const emptyMethod = { name: '', kind: 'CARD', maxInstallments: '1' }

function MethodForm({ userId, store, method, onDone }) {
  const create = useCreatePaymentMethod(userId, store.id)
  const update = useUpdatePaymentMethod(userId, store.id)
  const [values, setValues] = useState(method ? { name: method.name, kind: method.kind, maxInstallments: String(method.maxInstallments) } : emptyMethod)
  const [active, setActive] = useState(method?.active ?? true)
  const [error, setError] = useState('')
  const pending = !method && create.pendingOperation
  const busy = create.sending || update.isPending
  useUnsavedGuard(JSON.stringify(values) !== JSON.stringify(method ? { name: method.name, kind: method.kind, maxInstallments: String(method.maxInstallments) } : emptyMethod))
  const set = (name, value) => setValues(previous => ({ ...previous, [name]: value }))

  async function submit(event) {
    event.preventDefault()
    setError('')
    const max = Number(values.maxInstallments)
    if (!pending) {
      if (values.name.trim().length < 2) return setError('Informe o nome com pelo menos 2 caracteres.')
      if (!Number.isInteger(max) || max < 1 || max > 60) return setError('Parcelas máximas devem ser de 1 a 60.')
      if (values.kind === 'IMMEDIATE' && max !== 1) return setError('Pagamento à vista aceita somente 1 parcela.')
    }
    const body = { name: values.name.trim(), kind: values.kind, maxInstallments: max }
    try {
      const saved = method ? await update.mutateAsync({ id: method.id, version: method.version, active, ...body }) : await create.submit(body)
      onDone(saved)
    } catch (err) { setError(err.message) }
  }

  if (pending) {
    return <form className="customer-form" aria-label="Forma de pagamento" onSubmit={submit}>
      <p className="catalog-hint" role="status">Há um cadastro aguardando confirmação ({pending.name}). Confirme o mesmo envio para evitar duplicação.</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Enviando...' : 'Confirmar mesmo cadastro'}</button>
    </form>
  }
  return <form className="flow-form" aria-label={method ? `Editar ${method.name}` : 'Nova forma de pagamento'} onSubmit={submit}>
    <fieldset className="flow-fieldset" disabled={busy}>
      <div className="flow-section">
        <div className="flow-fields three">
          <FlowField label="Nome"><input maxLength={40} value={values.name} onChange={event => set('name', event.target.value)} /></FlowField>
          <FlowField label="Tipo">
            <select aria-label="Tipo" value={values.kind} onChange={event => set('kind', event.target.value)}>
              {Object.entries(kindNames).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></FlowField>
          <FlowField label="Parcelas máximas">
            <input inputMode="numeric" maxLength={2} value={values.maxInstallments} onChange={event => set('maxInstallments', event.target.value)} /></FlowField>
        </div>
        {method && <label className="flow-check"><input type="checkbox" checked={active} onChange={event => setActive(event.target.checked)} />Forma ativa nas vendas</label>}
      </div>
    </fieldset>
    <p className="flow-hint">Cartão e financeira parcelam na maquininha ou no banco; carnê/cheque próprio gera contas a receber da loja.</p>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <FlowFooter summary={method ? 'Editando' : 'Novo cadastro'} total={values.name.trim() || '—'}>
      <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Salvando...' : method ? 'Salvar forma' : 'Cadastrar forma'}</button>
    </FlowFooter>
  </form>
}

const emptyRate = { firstPaymentDays: '0', installments: '', factor: '', tac: '0,00', surcharge: '0,00' }
const toRow = rate => ({ firstPaymentDays: String(rate.firstPaymentDays), installments: String(rate.installments),
  factor: String(rate.factor).replace('.', ','), tac: String(rate.tac).replace('.', ','), surcharge: String(rate.surcharge).replace('.', ',') })

// Linha ainda em edicao vira taxa do servidor (texto decimal) ou null se estiver incompleta/invalida.
function parseRow(row, max) {
  const days = Number(row.firstPaymentDays)
  const installments = Number(row.installments)
  const tac = toCents(row.tac)
  const surcharge = toCents(row.surcharge)
  const factor = factorUnits(row.factor)
  if (!Number.isInteger(days) || days < 0 || days > 3650 || !Number.isInteger(installments) || installments < 1 || installments > max
    || tac === null || surcharge === null || factor === null || factor <= 0n) return null
  const text = String(factor).padStart(6, '0')
  return { firstPaymentDays: days, installments, factor: `${text.slice(0, -5)}.${text.slice(-5)}`, tac: plainDecimal(tac), surcharge: plainDecimal(surcharge) }
}

function RatesEditor({ userId, store, method, canWrite, onSaved }) {
  const query = useFinancingRates(userId, store.id, method.id)
  const mutation = useSaveFinancingRates(userId, store.id, method.id)
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [amount, setAmount] = useState('1000,00')
  const [simDays, setSimDays] = useState('')
  const current = rows ?? query.data?.map(toRow) ?? []
  useUnsavedGuard(rows !== null)

  if (query.isPending) return <p role="status">Carregando taxas...</p>
  if (query.isError) return <QueryError query={query} label="Não foi possível carregar as taxas" />

  const edit = (index, patch) => setRows(current.map((row, position) => position === index ? { ...row, ...patch } : row))
  const parsed = current.map(row => parseRow(row, method.maxInstallments))
  const days = [...new Set(parsed.filter(Boolean).map(rate => rate.firstPaymentDays))].sort((a, b) => a - b)
  const chosenDays = simDays !== '' && days.includes(Number(simDays)) ? Number(simDays) : days[0]
  const baseCents = toCents(amount)
  const plans = baseCents && baseCents > 0n && chosenDays !== undefined
    ? parsed.filter(rate => rate && rate.firstPaymentDays === chosenDays).sort((a, b) => a.installments - b.installments)
      .map(rate => installmentPlan(rate, baseCents)).filter(Boolean) : []

  async function save(event) {
    event.preventDefault()
    setError('')
    if (parsed.some(rate => rate === null)) {
      return setError(`Confira as linhas: parcelas de 1 a ${method.maxInstallments}, fator de 0,00001 a 99,99999 e valores com até duas casas decimais.`)
    }
    try {
      await mutation.mutateAsync(parsed)
      setRows(null)
      onSaved()
    } catch (err) { setError(err.message) }
  }

  return <section aria-label={`Taxas de ${method.name}`}>
    <p className="catalog-hint">Parcela do cliente = (valor + TAC) × fator + acréscimo; total = parcela × parcelas. O fator é o índice da financeira ou da operadora.
      Sem nenhuma taxa cadastrada, a forma de pagamento funciona sem juros.</p>
    <form onSubmit={save} aria-label="Tabela de taxas">
      <fieldset disabled={!canWrite || mutation.isPending}>
        {current.length === 0 && <p className="empty-state">Nenhuma taxa cadastrada.</p>}
        {current.map((row, index) => <div key={index} className="payment-row">
          <label>Prazo da 1ª parcela {index + 1} (dias)<input inputMode="numeric" maxLength={4} value={row.firstPaymentDays}
            onChange={event => edit(index, { firstPaymentDays: event.target.value })} /></label>
          <label>Parcelas {index + 1}<input inputMode="numeric" maxLength={2} value={row.installments}
            onChange={event => edit(index, { installments: event.target.value })} /></label>
          <label>Fator {index + 1}<input inputMode="decimal" maxLength={8} value={row.factor}
            onChange={event => edit(index, { factor: event.target.value })} /></label>
          <label>TAC {index + 1} (R$)<input inputMode="decimal" maxLength={13} value={row.tac}
            onChange={event => edit(index, { tac: event.target.value })} /></label>
          <label>Acréscimo {index + 1} (R$)<input inputMode="decimal" maxLength={13} value={row.surcharge}
            onChange={event => edit(index, { surcharge: event.target.value })} /></label>
          {canWrite && <button type="button" className="secondary-button" aria-label={`Remover taxa ${index + 1}`}
            onClick={() => setRows(current.filter((_, position) => position !== index))}>Remover</button>}
        </div>)}
        {canWrite && <div className="order-actions">
          <button type="button" className="secondary-button" disabled={current.length >= 500}
            onClick={() => setRows([...current, { ...emptyRate }])}>Adicionar taxa</button>
          <button type="submit" className="primary-button">{mutation.isPending ? 'Salvando taxas...' : 'Salvar taxas'}</button>
        </div>}
      </fieldset>
    </form>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <h4>Simulador</h4>
    <div className="payment-row">
      <label>Valor da venda (R$)<input inputMode="decimal" maxLength={13} value={amount} onChange={event => setAmount(event.target.value)} /></label>
      <label>Prazo da 1ª parcela
        <select aria-label="Prazo do simulador" value={chosenDays ?? ''} onChange={event => setSimDays(event.target.value)}>
          {days.length === 0 && <option value="">Sem taxas</option>}
          {days.map(value => <option key={value} value={value}>{value} dias</option>)}
        </select></label>
    </div>
    {plans.length === 0 ? <p className="catalog-hint">Informe um valor e taxas válidas para simular.</p>
      : <ul className="receivables-list" aria-label="Simulação de parcelas">{plans.map(plan => <li key={plan.installments} className="receivable">
        <div className="receivable-main"><strong>{describePlan(plan)}</strong></div></li>)}</ul>}
  </section>
}

export default function PaymentMethodsPanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const methods = usePaymentMethods(userId, store.id)
  const setDefault = useSetDefaultPaymentMethod(userId, store.id)
  const [defaultError, setDefaultError] = useState('')
  const [editing, setEditing] = useState(null)
  const [ratesFor, setRatesFor] = useState(null)
  const notify = useToast()

  return <section className="receivables-panel" aria-label={`Formas de pagamento de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">VENDAS E RECEBIMENTOS</span><h2>Formas de pagamento</h2>
      <p>Cadastro único da empresa. Cartão, financeira e carnê podem ter tabela de taxas para calcular a parcela do cliente.</p></div>
      <span className="team-icon"><Icon name="orders" size={28} /></span></div>
    {canWrite && <FlowToolbar><button type="button" className="primary-button" onClick={() => setEditing({})}>+ Nova forma</button></FlowToolbar>}
    <p className="catalog-hint">A forma <strong>padrão</strong> vem escolhida na primeira linha de pagamento da venda. Sem padrão, a linha começa sem forma escolhida.</p>
    {defaultError && <div className="alert alert-error" role="alert">{defaultError}</div>}
    {methods.isPending ? <p role="status">Carregando formas de pagamento...</p>
      : methods.isError ? <QueryError query={methods} label="Não foi possível carregar as formas de pagamento" />
        : methods.data.length === 0 ? <p className="flow-empty">Nenhuma forma de pagamento cadastrada.</p>
          : <ul className="flow-cards" aria-label="Formas de pagamento">{methods.data.map(method => <li key={method.id} className="flow-card">
            <span className="flow-number">{method.kind === 'IMMEDIATE' ? 'À vista' : `${method.maxInstallments}x`}</span>
            <div className="flow-info"><strong>{method.name}{method.defaultMethod && <StatusBadge>Padrão</StatusBadge>}{!method.active && <StatusBadge negative>Inativa</StatusBadge>}</strong>
              <span>{kindNames[method.kind]} · até {method.maxInstallments}x{method.active ? '' : ' · Inativa'}</span></div>
            <div className="flow-actions">
              <button type="button" className="secondary-button" aria-label={`Taxas de ${method.name}`} onClick={() => setRatesFor(method)}>Taxas</button>
              {canWrite && method.active && <button type="button" className="secondary-button" disabled={setDefault.isPending}
                aria-label={`${method.defaultMethod ? 'Remover padrão de' : 'Definir como padrão'} ${method.name}`}
                onClick={async () => {
                  setDefaultError('')
                  try { await setDefault.mutateAsync({ id: method.id, value: !method.defaultMethod }) } catch (err) { setDefaultError(err.message) }
                }}>{method.defaultMethod ? 'Remover padrão' : 'Definir como padrão'}</button>}
              {canWrite && <button type="button" className="secondary-button" aria-label={`Editar ${method.name}`} onClick={() => setEditing(method)}>Editar</button>}
            </div></li>)}</ul>}
    {editing && <Modal title={editing.id ? 'Editar forma de pagamento' : 'Nova forma de pagamento'} onClose={() => setEditing(null)}>
      <MethodForm userId={userId} store={store} method={editing.id ? editing : null} onDone={saved => {
        notify(`Forma ${saved.name} salva.`)
        setEditing(null)
      }} /></Modal>}
    {ratesFor && <Modal title={`Taxas de ${ratesFor.name}`} onClose={() => setRatesFor(null)}>
      <RatesEditor userId={userId} store={store} method={ratesFor} canWrite={canWrite} onSaved={() => notify('Taxas salvas.')} /></Modal>}
  </section>
}
