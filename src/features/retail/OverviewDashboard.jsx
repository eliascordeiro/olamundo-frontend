import Icon from '../../components/Icon'
import { StatusBadge } from '../../components/flow'
import { useCashClosing } from '../cash/queries'
import { useOrders } from '../orders/queries'
import { usePayables } from '../payables/queries'
import { fromCents, money, serverCents } from '../payments/format'
import { useReceivables } from '../payments/queries'
import { useServices } from '../services/queries'
import './overview.css'

const zoneDay = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const statusNames = { DRAFT: 'Rascunho', CONFIRMED: 'Confirmada', CANCELLED: 'Cancelada' }
const time = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })
const dayMonth = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' })

// Contagens vem de paginas de 20: acima disso mostra "20+" em vez de um numero falso.
const countText = query => query.data ? `${query.data.content.length}${query.data.hasNext ? '+' : ''}` : '—'

function Kpi({ icon, label, value, detail, loading, tone, onClick }) {
  return <button type="button" className={`dash-kpi${tone ? ` ${tone}` : ''}`} onClick={onClick} aria-label={`${label}: ${loading ? 'carregando' : value}`}>
    <span className="dash-kpi-icon"><Icon name={icon} size={20} /></span>
    <span className="dash-kpi-label">{label}</span>
    {loading ? <span className="skeleton skeleton-value" aria-hidden="true" /> : <strong className="dash-kpi-value">{value}</strong>}
    <span className="dash-kpi-detail">{loading ? ' ' : detail}</span>
  </button>
}

export default function OverviewDashboard({ userId, store, onSectionChange, onOpenOrder }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const today = zoneDay()
  const closing = useCashClosing(userId, store.id, today, canWrite)
  const orders = useOrders(userId, store.id, 0)
  const services = useServices(userId, store.id, { status: 'OPEN' })
  const payables = usePayables(userId, store.id, 'OPEN', '', 0, canWrite)
  const receivables = useReceivables(userId, store.id, 'OPEN', 0)

  const sales = closing.data?.sales
  const salesCount = sales?.count ?? 0
  const average = salesCount > 0 ? fromCents(serverCents(sales.amount) / BigInt(salesCount)) : null
  const overduePayables = (payables.data?.content ?? []).filter(item => item.dueDate < today)
  const overdueReceivables = canWrite ? (receivables.data?.content ?? []).filter(item => item.dueDate < today) : []
  const withoutProvider = (services.data?.content ?? []).filter(job => !job.providerId)
  const drafts = closing.data?.drafts?.count ?? 0

  const alerts = [
    overduePayables.length > 0 && { id: 'payables', text: `${overduePayables.length}${payables.data.hasNext ? '+' : ''} ${overduePayables.length === 1 ? 'conta a pagar vencida' : 'contas a pagar vencidas'}`, section: 'payables' },
    overdueReceivables.length > 0 && { id: 'receivables', text: `${overdueReceivables.length}${receivables.data.hasNext ? '+' : ''} ${overdueReceivables.length === 1 ? 'parcela a receber vencida' : 'parcelas a receber vencidas'}`, section: 'receivables' },
    withoutProvider.length > 0 && { id: 'services', text: `${withoutProvider.length} ${withoutProvider.length === 1 ? 'serviço sem prestador' : 'serviços sem prestador'}`, section: 'services' },
    drafts > 0 && { id: 'drafts', text: `${drafts} ${drafts === 1 ? 'rascunho de venda criado hoje' : 'rascunhos de venda criados hoje'}`, section: 'orders' },
  ].filter(Boolean)
  const alertsLoading = canWrite && (payables.isPending || receivables.isPending || closing.isPending)
  const recent = (orders.data?.content ?? []).slice(0, 5)

  return <div className="dashboard">
    <div className="dash-actions">
      <button type="button" className="primary-button" onClick={() => onSectionChange('catalog')}>Consultar produtos <Icon name="arrow" size={17} /></button>
      <button type="button" className="secondary-button" onClick={() => onSectionChange('orders')}>Nova venda</button>
    </div>
    <div className="dash-kpis" aria-label="Indicadores do dia">
      {canWrite && <>
        <Kpi icon="orders" label="Vendas de hoje" loading={closing.isPending} value={sales ? money(sales.amount) : '—'}
          detail={salesCount > 0 ? `${salesCount} ${salesCount === 1 ? 'venda' : 'vendas'} · ticket médio ${average}` : 'Nenhuma venda confirmada ainda'}
          onClick={() => onSectionChange('reports')} />
        <Kpi icon="tag" label="Caixa do dia" loading={closing.isPending} value={closing.data ? money(closing.data.cashBalance) : '—'}
          detail={closing.data ? `À vista ${money(closing.data.immediate)} · carnês ${money(closing.data.receivablesReceived.amount)}` : ''}
          onClick={() => onSectionChange('cash')} />
        <Kpi icon="truck" label="Serviços em aberto" loading={services.isPending} value={countText(services)}
          detail={withoutProvider.length > 0 ? `${withoutProvider.length} sem prestador` : 'Todos com prestador'}
          tone={withoutProvider.length > 0 ? 'warn' : ''} onClick={() => onSectionChange('services')} />
        <Kpi icon="orders" label="Vencidas" loading={payables.isPending || receivables.isPending}
          value={`${overduePayables.length + overdueReceivables.length}`}
          detail={`${overduePayables.length} a pagar · ${overdueReceivables.length} a receber`}
          tone={overduePayables.length + overdueReceivables.length > 0 ? 'danger' : ''}
          onClick={() => onSectionChange(overduePayables.length >= overdueReceivables.length ? 'payables' : 'receivables')} />
      </>}
      {!canWrite && <>
        <Kpi icon="truck" label="Serviços em aberto" loading={services.isPending} value={countText(services)} detail="Das vendas da loja"
          onClick={() => onSectionChange('services')} />
        <Kpi icon="orders" label="Últimas vendas" loading={orders.isPending} value={`${recent.length}`} detail="Listadas ao lado"
          onClick={() => onSectionChange('orders')} />
      </>}
    </div>
    <div className="dash-columns">
      <section className="dash-panel" aria-label="Últimas vendas">
        <header><h3>Últimas vendas</h3><button type="button" className="inline-button" onClick={() => onSectionChange('orders')}>Ver todas <Icon name="arrow" size={15} /></button></header>
        {orders.isPending ? <div className="skeleton skeleton-list" aria-hidden="true" />
          : recent.length === 0 ? <p className="dash-empty">Nenhuma venda ainda. Comece pelo catálogo e monte a primeira.</p>
            : <ul className="dash-list">{recent.map(order => <li key={order.id}>
              <button type="button" onClick={() => onOpenOrder(order.id)} aria-label={`Abrir venda nº ${order.number}`}>
                <span className="dash-list-main"><strong>Venda nº {order.number}</strong>
                  <small>{order.customerName ?? 'Consumidor final'} · {dayMonth.format(new Date(order.createdAt))} {time.format(new Date(order.createdAt))}</small></span>
                <StatusBadge negative={order.status === 'CANCELLED'}>{statusNames[order.status] ?? order.status}</StatusBadge>
                <strong className="dash-list-value">{money(order.total)}</strong>
              </button></li>)}</ul>}
      </section>
      <section className="dash-panel" aria-label="Atenção hoje">
        <header><h3>Atenção hoje</h3></header>
        {alertsLoading ? <div className="skeleton skeleton-list" aria-hidden="true" />
          : alerts.length === 0 ? <p className="dash-ok"><Icon name="shield" size={18} /> Tudo em dia por aqui.</p>
            : <ul className="dash-list">{alerts.map(alert => <li key={alert.id}>
              <button type="button" onClick={() => onSectionChange(alert.section)}>
                <span className="dash-dot" aria-hidden="true" /><span className="dash-list-main"><strong>{alert.text}</strong></span>
                <Icon name="arrow" size={16} />
              </button></li>)}</ul>}
      </section>
    </div>
  </div>
}
