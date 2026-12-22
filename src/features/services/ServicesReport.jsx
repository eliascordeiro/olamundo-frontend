import { useCallback, useState } from 'react'
import PrintDocument from '../../components/PrintDocument'
import QueryError from '../../components/QueryError'
import { FlowField, FlowToolbar } from '../../components/flow'
import { useAssemblers } from '../deliveries/queries'
import { fromCents, isoDate, money, serverCents } from '../payments/format'
import { useServicesReport, useServiceTypes } from './queries'
import '../reports/reports.css'

const zoneDay = date => date.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const monthStart = () => `${zoneDay(new Date()).slice(0, 8)}01`
const doneDay = instant => zoneDay(new Date(instant))

export default function ServicesReport({ userId, store }) {
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(() => zoneDay(new Date()))
  const [typeId, setTypeId] = useState('')
  const [providerId, setProviderId] = useState('')
  const types = useServiceTypes(userId, store.id)
  const providers = useAssemblers(userId, store.id)
  const report = useServicesReport(userId, store.id, { from, to, typeId, providerId }, true)
  const rows = report.data ?? []
  const byProvider = Object.values(rows.reduce((groups, row) => {
    const entry = groups[row.providerId] ?? { name: row.providerName, count: 0, base: 0n, commission: 0n }
    entry.count += 1
    entry.base += serverCents(row.baseAmount)
    entry.commission += serverCents(row.commissionAmount)
    groups[row.providerId] = entry
    return groups
  }, {}))
  const total = key => rows.reduce((sum, row) => sum + serverCents(row[key]), 0n)
  const [printing, setPrinting] = useState(false)
  const closePrint = useCallback(() => setPrinting(false), [])
  const tables = () => <>
    <div className="report-table-wrap"><table className="report-table report-detail">
      <caption className="sr-only">Comissão por prestador</caption>
      <thead><tr><th scope="col">Prestador</th><th scope="col">Serviços</th><th scope="col">Base</th><th scope="col">Comissão</th></tr></thead>
      <tbody>{byProvider.map(entry => <tr key={entry.name}><td>{entry.name}</td><td>{entry.count}</td><td>{fromCents(entry.base)}</td>
        <td>{fromCents(entry.commission)}</td></tr>)}</tbody>
      <tfoot><tr><td>Total</td><td>{rows.length}</td><td>{fromCents(total('baseAmount'))}</td><td>{fromCents(total('commissionAmount'))}</td></tr></tfoot>
    </table></div>
    <div className="report-table-wrap"><table className="report-table report-detail">
      <caption className="sr-only">Serviços concluídos</caption>
      <thead><tr><th scope="col">Concluído</th><th scope="col">Serviço</th><th scope="col">Venda</th><th scope="col">Cliente</th><th scope="col">Prestador</th>
        <th scope="col">Base</th><th scope="col">Taxa</th><th scope="col">Comissão</th></tr></thead>
      <tbody>{rows.map(row => <tr key={row.id}><td>{isoDate(doneDay(row.completedAt))}</td>
        <td>{row.typeName} · {row.productName}<small className="report-sub">{row.quantity} un · SKU {row.sku}</small></td>
        <td>#{row.orderNumber}</td><td>{row.customerName ?? 'Consumidor final'}</td><td>{row.providerName}</td>
        <td>{money(row.baseAmount)}</td><td>{row.commissionRate}%</td><td>{money(row.commissionAmount)}</td></tr>)}</tbody>
    </table></div>
  </>

  return <>
    <FlowToolbar>
      <FlowField label="De"><input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} /></FlowField>
      <FlowField label="Até"><input type="date" value={to} min={from} onChange={event => setTo(event.target.value)} /></FlowField>
      <FlowField label="Tipo"><select aria-label="Tipo" value={typeId} onChange={event => setTypeId(event.target.value)}>
        <option value="">Todos</option>{(types.data ?? []).map(type => <option key={type.id} value={type.id}>{type.name}</option>)}</select></FlowField>
      <FlowField label="Prestador"><select aria-label="Prestador" value={providerId} onChange={event => setProviderId(event.target.value)}>
        <option value="">Todos</option>{(providers.data ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FlowField>
    </FlowToolbar>
    {!from || !to ? <p className="catalog-hint">Informe o período.</p>
      : report.isPending ? <p role="status">Carregando relatório...</p>
        : report.isError && !report.data ? <QueryError query={report} label="Não foi possível carregar o relatório" />
          : rows.length === 0 ? <p className="flow-empty">Nenhum serviço concluído neste período.</p>
            : <>
              <div className="flow-actions flow-batch">
                <button type="button" className="secondary-button" onClick={() => setPrinting(true)}>Imprimir relatório</button>
              </div>
              {tables()}
              {printing && <PrintDocument userId={userId} store={store} title="Serviços concluídos" onDone={closePrint}>
                <p className="print-note">Período: {isoDate(from)} a {isoDate(to)}</p>
                {tables()}
              </PrintDocument>}
            </>}
  </>
}
