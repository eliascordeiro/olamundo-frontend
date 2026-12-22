import { useCallback, useState } from 'react'
import { getDispatchSheets } from '../../api'
import PrintDocument from '../../components/PrintDocument'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField, FlowToolbar } from '../../components/flow'
import { isoDate, money } from '../payments/format'
import { DeliverySheets } from './DispatchDocuments'
import { addressLine, assemblyStatusNames, deliveryStatusNames } from './format'
import { useDeliveries, useDeliveryAction } from './queries'
import './deliveries.css'

function Row({ userId, store, delivery, canWrite, selected, onToggle }) {
  const action = useDeliveryAction(userId, store.id)
  const notify = useToast()
  const [error, setError] = useState('')

  async function run(kind, message) {
    setError('')
    try {
      await action.mutateAsync({ action: kind, orderId: delivery.orderId, version: delivery.version })
      notify(message)
    } catch (err) { setError(err.message) }
  }

  const label = delivery.customerName ?? 'Consumidor final'
  const [, month, day] = String(delivery.scheduledDate).split('-')
  const monthName = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'][Number(month) - 1]
  return <li className="flow-card flow-due">
    <span className="flow-number flow-date"><b>{day}</b><small>{monthName}</small></span>
    <div className="flow-info">
      <label className="flow-select"><input type="checkbox" checked={selected} onChange={onToggle}
        aria-label={`Selecionar entrega de ${label}`} /> <strong>{label}</strong></label>
      <span>{deliveryStatusNames[delivery.status]} · {isoDate(delivery.scheduledDate)} · Venda {delivery.orderId.slice(0, 8)} · {money(delivery.orderTotal)}</span>
      <span>{addressLine(delivery)}</span>
      {delivery.servicesTotal > 0 && <span>{assemblyStatusNames[delivery.assemblyStatus]} ({delivery.servicesDone}/{delivery.servicesTotal})
        {delivery.assemblerName && ` · ${delivery.assemblerName}`}{delivery.assemblyDate && ` · ${isoDate(delivery.assemblyDate)}`}</span>}
    </div>
    {canWrite && <div className="flow-actions">
      {delivery.status === 'SCHEDULED' && <button type="button" className="primary-button" disabled={action.isPending}
        aria-label={`Marcar entrega de ${label} como entregue`} onClick={() => run('deliver', 'Entrega baixada.')}>Marcar entregue</button>}
    </div>}
    {error && <div className="alert alert-error flow-card-extra" role="alert">{error}</div>}
  </li>
}

export default function DeliveriesPanel({ userId, store }) {
  const [status, setStatus] = useState('SCHEDULED')
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState([])
  const [sheets, setSheets] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const notify = useToast()
  const action = useDeliveryAction(userId, store.id)
  const deliveries = useDeliveries(userId, store.id, status, page)
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const rows = deliveries.data?.content ?? []
  const chosen = rows.filter(delivery => selected.includes(delivery.orderId))
  const pending = chosen.filter(delivery => delivery.status === 'SCHEDULED')
  const closePrint = useCallback(() => setSheets(null), [])

  function change(update) {
    update()
    setSelected([])
    setError('')
  }

  async function print() {
    setError('')
    setBusy(true)
    try { setSheets(await getDispatchSheets(store.id, chosen.map(delivery => delivery.orderId))) }
    catch (err) { setError(err.message) }
    finally { setBusy(false) }
  }

  async function deliverAll() {
    setError('')
    setBusy(true)
    const failures = []
    for (const delivery of pending) {
      try { await action.mutateAsync({ action: 'deliver', orderId: delivery.orderId, version: delivery.version }) }
      catch (err) { failures.push(`${delivery.customerName ?? 'Consumidor final'}: ${err.message}`) }
    }
    setBusy(false)
    setSelected([])
    if (failures.length) setError(failures.join(' '))
    else notify(`${pending.length} ${pending.length === 1 ? 'entrega baixada' : 'entregas baixadas'}.`)
  }

  return <section className="deliveries-panel" aria-label={`Entregas de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">ENTREGA E SERVIÇOS</span><h2>Entregas</h2>
        <p>Agende pela venda confirmada (em Vendas). Aqui você acompanha e dá baixa, em ordem de data.</p></div>
    </div>
    <FlowToolbar>
      <FlowField label="Situação">
        <select value={status} onChange={event => change(() => { setStatus(event.target.value); setPage(0) })}>
          <option value="SCHEDULED">Agendadas</option>
          <option value="DELIVERED">Entregues</option>
          <option value="CANCELLED">Canceladas</option>
          <option value="">Todas</option>
        </select></FlowField>
    </FlowToolbar>
    {rows.length > 0 && <div className="flow-actions flow-batch">
      <button type="button" className="secondary-button" disabled={busy}
        onClick={() => setSelected(chosen.length === rows.length ? [] : rows.map(delivery => delivery.orderId))}>
        {chosen.length === rows.length ? 'Desmarcar todas' : 'Marcar todas'}</button>
      <button type="button" className="secondary-button" disabled={busy || chosen.length === 0} onClick={print}>
        Imprimir romaneio ({chosen.length})</button>
      {canWrite && <button type="button" className="secondary-button" disabled={busy || pending.length === 0} onClick={deliverAll}>
        Dar baixa nas marcadas ({pending.length})</button>}
    </div>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {sheets && <PrintDocument userId={userId} store={store} title="Romaneio de entregas" onDone={closePrint}>
      <DeliverySheets sheets={sheets} /></PrintDocument>}
    {deliveries.isPending ? <p role="status">Carregando entregas...</p>
      : deliveries.isError ? <QueryError query={deliveries} label="Não foi possível carregar as entregas" />
        : rows.length === 0 ? <p className="flow-empty">Nenhuma entrega nesta página.</p>
          : <ul className="flow-cards" aria-label="Entregas">{rows.map(delivery =>
            <Row key={`${delivery.orderId}-${delivery.version}`} userId={userId} store={store} delivery={delivery} canWrite={canWrite}
              selected={selected.includes(delivery.orderId)}
              onToggle={() => setSelected(previous => previous.includes(delivery.orderId)
                ? previous.filter(id => id !== delivery.orderId) : [...previous, delivery.orderId])} />)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das entregas">
      <button type="button" className="secondary-button" disabled={page === 0 || deliveries.isFetching}
        onClick={() => change(() => setPage(value => value - 1))}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button"
        disabled={deliveries.isError || !deliveries.data?.hasNext || deliveries.isFetching}
        onClick={() => change(() => setPage(value => value + 1))}>Próxima página</button>
    </nav>
  </section>
}
