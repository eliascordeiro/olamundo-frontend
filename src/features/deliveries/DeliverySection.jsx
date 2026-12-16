import { useState } from 'react'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { useDeliveryAddresses } from '../customers/queries'
import { isoDate } from '../payments/format'
import { addressLine, deliveryStatusNames } from './format'
import { useDeliveryAction, useOrderDelivery } from './queries'
import OrderServices from './OrderServices'
import './deliveries.css'

function AddressSelect({ userId, store, customerId, value, onChange }) {
  const addresses = useDeliveryAddresses(userId, store.id, customerId)
  return <label>Endereço de entrega
    <select value={value} onChange={event => onChange(event.target.value)}>
      <option value="">Endereço principal do cliente</option>
      {(addresses.data ?? []).map(address => <option key={address.id} value={address.id}>
        {address.street}{address.number ? `, ${address.number}` : ''}{address.city ? ` — ${address.city}` : ''}</option>)}
    </select></label>
}

function DeliveryForm({ userId, store, order, delivery, onDone }) {
  const action = useDeliveryAction(userId, store.id)
  const notify = useToast()
  const [values, setValues] = useState({
    scheduledDate: delivery?.scheduledDate ?? '', addressId: '', notes: delivery?.notes ?? '',
  })
  const [error, setError] = useState('')
  const set = patch => setValues(previous => ({ ...previous, ...patch }))

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!values.scheduledDate) {
      setError('Informe a data da entrega.')
      return
    }
    const body = {
      scheduledDate: values.scheduledDate,
      ...(values.addressId && { addressId: values.addressId }),
      ...(values.notes.trim() && { notes: values.notes.trim() }),
    }
    try {
      await action.mutateAsync({ action: delivery ? 'update' : 'schedule', orderId: order.summary.id, version: delivery?.version, body })
      notify(delivery ? 'Entrega atualizada.' : 'Entrega agendada.')
      onDone()
    } catch (err) { setError(err.message) }
  }

  return <form className="delivery-form" onSubmit={submit} aria-label={delivery ? 'Alterar entrega' : 'Agendar entrega'}>
    <fieldset disabled={action.isPending}>
      <div className="delivery-fields">
        <label>Data da entrega<input type="date" value={values.scheduledDate} onChange={event => set({ scheduledDate: event.target.value })} /></label>
        {order.summary.customerId
          ? <AddressSelect userId={userId} store={store} customerId={order.summary.customerId} value={values.addressId}
            onChange={addressId => set({ addressId })} />
          : <p className="catalog-hint">Venda sem cliente: entrega sem endereço (retirada).</p>}
      </div>
      <label>Observações<textarea maxLength={500} rows={2} value={values.notes} onChange={event => set({ notes: event.target.value })} /></label>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="order-actions">
        <button type="submit" className="primary-button">{action.isPending ? 'Salvando entrega...' : delivery ? 'Salvar alterações' : 'Agendar entrega'}</button>
        {delivery && <button type="button" className="secondary-button" onClick={onDone}>Voltar</button>}
      </div>
    </fieldset>
  </form>
}

function DeliveryBlock({ userId, store, order }) {
  const delivery = useOrderDelivery(userId, store.id, order.summary.id)
  const action = useDeliveryAction(userId, store.id)
  const notify = useToast()
  const [editing, setEditing] = useState(false)
  const [error, setError] = useState('')
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  if (delivery.isPending) return <p role="status">Carregando entrega...</p>
  if (delivery.isError) return <QueryError query={delivery} label="Não foi possível carregar a entrega" />
  const current = delivery.data

  async function run(kind, message) {
    setError('')
    try {
      await action.mutateAsync({ action: kind, orderId: order.summary.id, version: current.version })
      notify(message)
    } catch (err) { setError(err.message) }
  }

  if (!current) {
    return <section className="delivery-section" aria-label="Entrega da venda">
      <h4>Entrega</h4>
      {canWrite ? <DeliveryForm userId={userId} store={store} order={order} delivery={null}
        onDone={() => {}} /> : <p className="catalog-hint">Entrega ainda não agendada.</p>}
    </section>
  }
  if (editing && canWrite && current.status === 'SCHEDULED') {
    return <section className="delivery-section" aria-label="Entrega da venda"><h4>Entrega</h4>
      <DeliveryForm userId={userId} store={store} order={order} delivery={current}
        onDone={() => setEditing(false)} /></section>
  }
  return <section className="delivery-section" aria-label="Entrega da venda">
    <h4>Entrega</h4>
    <p><strong>{deliveryStatusNames[current.status]}</strong> · {isoDate(current.scheduledDate)} · {addressLine(current)}</p>
    {current.notes && <p className="catalog-hint">{current.notes}</p>}
    {canWrite && <div className="order-actions">
      {current.status === 'SCHEDULED' && <>
        <button type="button" className="secondary-button" onClick={() => setEditing(true)}>Alterar entrega</button>
        <button type="button" className="primary-button" disabled={action.isPending}
          onClick={() => run('deliver', 'Entrega baixada.')}>Marcar como entregue</button>
      </>}
    </div>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
  </section>
}

export default function DeliverySection(props) {
  return <>
    <DeliveryBlock {...props} />
    <OrderServices {...props} />
  </>
}
