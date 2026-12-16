import { useState } from 'react'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { isoDate } from '../payments/format'
import { useServiceTypes } from '../services/queries'
import { serviceStatusNames } from './format'
import { useAssemblers, useOrderServiceAction, useOrderServices } from './queries'

function JobRow({ job, providers, canWrite, busy, onRun }) {
  const [providerId, setProviderId] = useState(job.providerId ?? '')
  const [date, setDate] = useState(job.scheduledDate ?? '')
  const open = job.status === 'OPEN'
  const label = `${job.productName} — ${job.typeName}`
  return <li className="order-service">
    <div className="order-service-info">
      <strong>{label}</strong>
      <span>{serviceStatusNames[job.status]}{job.providerName && ` · ${job.providerName}`}
        {job.scheduledDate && ` · ${isoDate(job.scheduledDate)}`}</span>
    </div>
    {canWrite && open && <div className="order-service-actions">
      <select aria-label={`Prestador de ${label}`} value={providerId} onChange={event => setProviderId(event.target.value)}>
        <option value="">Prestador a definir</option>
        {providers.filter(item => item.active || item.id === job.providerId).map(item =>
          <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <input type="date" aria-label={`Data de ${label}`} value={date} onChange={event => setDate(event.target.value)} />
      <button type="button" className="secondary-button" disabled={busy}
        onClick={() => onRun({ action: 'assign', id: job.id, version: job.version, providerId: providerId || null, scheduledDate: date || null }, 'Serviço agendado.')}>Agendar</button>
      <button type="button" className="primary-button" disabled={busy || !job.providerId}
        title={job.providerId ? undefined : 'Agende com um prestador antes de concluir'}
        aria-label={`Concluir ${label}`}
        onClick={() => onRun({ action: 'complete', id: job.id, version: job.version }, 'Serviço concluído.')}>Concluir</button>
    </div>}
  </li>
}

export default function OrderServices({ userId, store, order }) {
  const orderId = order.summary.id
  const jobs = useOrderServices(userId, store.id, orderId)
  const providers = useAssemblers(userId, store.id)
  const types = useServiceTypes(userId, store.id)
  const action = useOrderServiceAction(userId, store.id, orderId)
  const notify = useToast()
  const [error, setError] = useState('')
  const [adding, setAdding] = useState({ productId: '', serviceTypeId: '' })
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'

  if (jobs.isPending || providers.isPending) return <p role="status">Carregando serviços...</p>
  if (jobs.isError) return <QueryError query={jobs} label="Não foi possível carregar os serviços" />
  const visible = jobs.data.filter(job => job.status !== 'CANCELLED')
  const activeTypes = (types.data ?? []).filter(type => type.active)
  if (!canWrite && visible.length === 0) return null

  async function run(body, message) {
    setError('')
    try {
      await action.mutateAsync(body)
      notify(message)
    } catch (err) { setError(err.message) }
  }

  async function add(event) {
    event.preventDefault()
    if (!adding.productId || !adding.serviceTypeId) {
      setError('Escolha o produto e o serviço.')
      return
    }
    await run({ action: 'add', ...adding }, 'Serviço incluído.')
    setAdding({ productId: '', serviceTypeId: '' })
  }

  return <section className="delivery-section order-services" aria-label="Serviços da venda">
    <h4>Serviços (montagem, instalação…)</h4>
    {visible.length === 0
      ? <p className="catalog-hint">Nenhum serviço nesta venda. Os produtos marcados com serviço aparecem aqui ao confirmar a venda.</p>
      : <ul className="order-service-list">{visible.map(job =>
        <JobRow key={`${job.id}-${job.version}`} job={job} providers={providers.data ?? []} canWrite={canWrite}
          busy={action.isPending} onRun={run} />)}</ul>}
    {canWrite && activeTypes.length > 0 && <form className="order-service-add" onSubmit={add} aria-label="Incluir serviço">
      <select aria-label="Produto do serviço" value={adding.productId} onChange={event => setAdding({ ...adding, productId: event.target.value })}>
        <option value="">Produto…</option>
        {order.items.map(item => <option key={item.productId} value={item.productId}>{item.productName}</option>)}
      </select>
      <select aria-label="Tipo de serviço" value={adding.serviceTypeId} onChange={event => setAdding({ ...adding, serviceTypeId: event.target.value })}>
        <option value="">Serviço…</option>
        {activeTypes.map(type => <option key={type.id} value={type.id}>{type.name}</option>)}
      </select>
      <button type="submit" className="secondary-button" disabled={action.isPending}>+ Incluir serviço</button>
    </form>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
  </section>
}
