import { useState } from 'react'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField, FlowToolbar } from '../../components/flow'
import { isoDate, money } from '../payments/format'
import { addressLine, assemblyStatusNames, deliveryStatusNames } from './format'
import { useDeliveries, useDeliveryAction } from './queries'
import './deliveries.css'

function Row({ userId, store, delivery, canWrite }) {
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
      <strong>{label}</strong>
      <span>{deliveryStatusNames[delivery.status]} · {isoDate(delivery.scheduledDate)} · Venda {delivery.orderId.slice(0, 8)} · {money(delivery.orderTotal)}</span>
      <span>{addressLine(delivery)}</span>
      <span>{assemblyStatusNames[delivery.assemblyStatus]}{delivery.assemblerName && ` · ${delivery.assemblerName}`}
        {delivery.assemblyDate && ` · ${isoDate(delivery.assemblyDate)}`}</span>
    </div>
    {canWrite && <div className="flow-actions">
      {delivery.status === 'SCHEDULED' && <button type="button" className="primary-button" disabled={action.isPending}
        aria-label={`Marcar entrega de ${label} como entregue`} onClick={() => run('deliver', 'Entrega baixada.')}>Marcar entregue</button>}
      {delivery.status === 'DELIVERED' && delivery.assemblyStatus === 'PENDING' && <button type="button" className="secondary-button"
        disabled={action.isPending} aria-label={`Concluir montagem de ${label}`} onClick={() => run('assemble', 'Montagem concluída.')}>Concluir montagem</button>}
    </div>}
    {error && <div className="alert alert-error flow-card-extra" role="alert">{error}</div>}
  </li>
}

export default function DeliveriesPanel({ userId, store }) {
  const [status, setStatus] = useState('SCHEDULED')
  const [page, setPage] = useState(0)
  const deliveries = useDeliveries(userId, store.id, status, page)
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'

  return <section className="deliveries-panel" aria-label={`Entregas de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">ENTREGA E MONTAGEM</span><h2>Entregas</h2>
        <p>Agende pela venda confirmada (em Vendas). Aqui você acompanha e dá baixa, em ordem de data.</p></div>
    </div>
    <FlowToolbar>
      <FlowField label="Situação">
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
          <option value="SCHEDULED">Agendadas</option>
          <option value="DELIVERED">Entregues</option>
          <option value="CANCELLED">Canceladas</option>
          <option value="">Todas</option>
        </select></FlowField>
    </FlowToolbar>
    {deliveries.isPending ? <p role="status">Carregando entregas...</p>
      : deliveries.isError ? <QueryError query={deliveries} label="Não foi possível carregar as entregas" />
        : deliveries.data.content.length === 0 ? <p className="flow-empty">Nenhuma entrega nesta página.</p>
          : <ul className="flow-cards" aria-label="Entregas">{deliveries.data.content.map(delivery =>
            <Row key={`${delivery.orderId}-${delivery.version}`} userId={userId} store={store} delivery={delivery} canWrite={canWrite} />)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das entregas">
      <button type="button" className="secondary-button" disabled={page === 0 || deliveries.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button"
        disabled={deliveries.isError || !deliveries.data?.hasNext || deliveries.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
  </section>
}
