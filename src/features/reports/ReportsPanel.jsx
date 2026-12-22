import { useCallback, useState } from 'react'
import { FlowField, FlowToolbar } from '../../components/flow'
import PrintDocument from '../../components/PrintDocument'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { fromCents, isoDate, money, serverCents } from '../payments/format'
import { useSellers } from '../orders/queries'
import { useCommissionRates, useReport, useSetCommissionRate, useTableReport } from './queries'
import MonthlyChart from './MonthlyChart'
import TableReportView from './TableReportView'
import './reports.css'

const zoneDay = date => date.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const monthStart = () => `${zoneDay(new Date()).slice(0, 8)}01`

const kinds = {
  'by-day': 'Vendas por dia',
  'by-salesperson': 'Vendas e comissão por vendedor',
  'commission-detail': 'Comissão detalhada',
  'commission-by-group': 'Comissão por grupo (MK)',
  payments: 'Formas de pagamento',
  'by-store': 'Vendas por loja (todas as lojas)',
}

// Relatórios em formato de tabela, calculados no servidor.
const tableKinds = {
  'markup-by-day': 'MK por dia',
  'markup-by-store': 'MK por loja (todas as lojas)',
  'by-product': 'Vendas por produto',
  'stock-balance': 'Balanço de estoque',
  'product-history': 'Histórico do produto',
  purchases: 'Compras no período',
  'payables-open': 'Contas a pagar em aberto (por vencimento)',
  'payables-paid': 'Contas pagas (por data de pagamento)',
}

const percent = value => value == null ? '—' : `${String(value).replace('.', ',')}%`

const sum = (rows, field) => rows.reduce((total, row) => total + serverCents(row[field]), 0n)

function Table({ caption, head, rows, foot, className = '' }) {
  return <div className="report-table-wrap"><table className={`report-table ${className}`}>
    <caption className="sr-only">{caption}</caption>
    <thead><tr>{head.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
    <tbody>{rows}</tbody>
    {foot && <tfoot><tr>{foot.map((cell, index) => <td key={index}>{cell}</td>)}</tr></tfoot>}
  </table></div>
}

function DayTable({ rows }) {
  return <Table caption="Vendas por dia" head={['Dia', 'Vendas', 'Itens', 'Descontos', 'Frete', 'Total', 'Custo', 'Margem', 'Comissão']}
    rows={rows.map(row => <tr key={row.day}><td>{isoDate(row.day)}</td><td>{row.orders}</td><td>{money(row.itemsTotal)}</td>
      <td>{money(row.discount)}</td><td>{money(row.freight)}</td><td>{money(row.total)}</td><td>{money(row.cost)}</td>
      <td>{money(row.margin)}{row.linesWithoutCost > 0 && <span title="Há itens sem custo cadastrado; a margem está superestimada"> *</span>}</td>
      <td>{money(row.commission)}</td></tr>)}
    foot={['Total', rows.reduce((total, row) => total + row.orders, 0), fromCents(sum(rows, 'itemsTotal')), fromCents(sum(rows, 'discount')),
      fromCents(sum(rows, 'freight')), fromCents(sum(rows, 'total')), fromCents(sum(rows, 'cost')), fromCents(sum(rows, 'margin')),
      fromCents(sum(rows, 'commission'))]} />
}

function SellerTable({ rows }) {
  return <Table caption="Vendas e comissão por vendedor" head={['Vendedor', 'Vendas', 'Itens', 'Frete', 'Total', 'Comissão']}
    rows={rows.map(row => <tr key={row.salespersonId ?? 'none'}><td>{row.name ?? 'Sem vendedor'}</td><td>{row.orders}</td>
      <td>{money(row.itemsTotal)}</td><td>{money(row.freight)}</td><td>{money(row.total)}</td><td>{money(row.commission)}</td></tr>)}
    foot={['Total', rows.reduce((total, row) => total + row.orders, 0), fromCents(sum(rows, 'itemsTotal')), fromCents(sum(rows, 'freight')),
      fromCents(sum(rows, 'total')), fromCents(sum(rows, 'commission'))]} />
}

function CommissionDetailTable({ rows }) {
  return <Table className="report-detail" caption="Comissão detalhada" head={['Venda', 'Data', 'Vendedor', 'Cliente', 'Produto', 'Qtde', 'Valor', 'Total', 'Taxa', 'Comissão', 'MK']}
    rows={rows.map((row, index) => <tr key={`${row.orderId}-${row.sku}-${index}`}>
      <td>#{row.orderNumber}</td><td>{isoDate(row.day)}</td><td>{row.salespersonName ?? 'Sem vendedor'}</td>
      <td>{row.customerName ?? 'Consumidor final'}</td>
      <td>{row.productName}<small className="report-sub"> · {row.sku}{row.groupName && ` · ${row.groupName}`}</small></td>
      <td>{row.quantity}</td><td>{money(row.unitPrice)}</td><td>{money(row.lineTotal)}</td>
      <td>{percent(row.commissionRate)}</td><td>{money(row.commissionAmount ?? '0.00')}</td>
      <td title={row.markup == null ? 'Sem custo cadastrado para calcular o MK' : undefined}>{percent(row.markup)}</td></tr>)}
    foot={['Total', '', '', '', '', rows.reduce((total, row) => total + row.quantity, 0), '', fromCents(sum(rows, 'lineTotal')), '',
      fromCents(rows.reduce((total, row) => total + serverCents(row.commissionAmount ?? '0.00'), 0n)), '']} />
}

function CommissionGroupTable({ rows }) {
  const costed = rows.filter(row => row.markup != null)
  const costedTotal = costed.reduce((total, row) => total + serverCents(row.itemsTotal), 0n)
  const costTotal = costed.reduce((total, row) => total + serverCents(row.cost), 0n)
  const totalMarkup = costTotal > 0n ? `${String(Number((costedTotal * 10000n) / costTotal - 10000n) / 100).replace('.', ',')}%` : '—'
  return <Table caption="Comissão resumida por grupo" head={['Grupo', 'Itens', 'Qtde', 'Total vendido', 'Custo', 'MK', 'Comissão']}
    rows={rows.map(row => <tr key={row.groupId ?? 'none'}><td>{row.groupName ?? 'Sem grupo'}</td><td>{row.lines}</td><td>{row.quantity}</td>
      <td>{money(row.itemsTotal)}</td>
      <td>{money(row.cost)}{row.linesWithoutCost > 0 && <span title="Há itens sem custo cadastrado; o custo e o MK ficam incompletos"> *</span>}</td>
      <td>{percent(row.markup)}</td><td>{money(row.commission)}</td></tr>)}
    foot={['Total', rows.reduce((total, row) => total + row.lines, 0), rows.reduce((total, row) => total + row.quantity, 0),
      fromCents(sum(rows, 'itemsTotal')), fromCents(sum(rows, 'cost')), totalMarkup, fromCents(sum(rows, 'commission'))]} />
}

function StoreTable({ rows }) {
  return <Table caption="Vendas por loja" head={['Loja', 'Vendas', 'Itens', 'Frete', 'Total', 'Comissão']}
    rows={rows.map(row => <tr key={row.storeId}><td>{row.name}</td><td>{row.orders}</td><td>{money(row.itemsTotal)}</td>
      <td>{money(row.freight)}</td><td>{money(row.total)}</td><td>{money(row.commission)}</td></tr>)}
    foot={['Total', rows.reduce((total, row) => total + row.orders, 0), fromCents(sum(rows, 'itemsTotal')), fromCents(sum(rows, 'freight')),
      fromCents(sum(rows, 'total')), fromCents(sum(rows, 'commission'))]} />
}

function PaymentTable({ rows }) {
  return <Table caption="Formas de pagamento" head={['Forma', 'Pagamentos', 'Valor']}
    rows={rows.map(row => <tr key={row.methodName}><td>{row.methodName}</td><td>{row.payments}</td><td>{money(row.amount)}</td></tr>)}
    foot={['Total', rows.reduce((total, row) => total + row.payments, 0), fromCents(sum(rows, 'amount'))]} />
}

function RateRow({ userId, store, rate }) {
  const mutation = useSetCommissionRate(userId, store.id)
  const notify = useToast()
  const [value, setValue] = useState(rate.storeRate ?? '')
  const [error, setError] = useState('')

  async function save(commission) {
    setError('')
    const normalized = commission === null ? null : String(commission).trim().replace(',', '.')
    if (normalized !== null && (!/^\d{1,3}(?:\.\d{1,2})?$/.test(normalized) || Number(normalized) > 100)) {
      setError('Informe de 0 a 100, com até duas casas decimais.')
      return
    }
    try {
      await mutation.mutateAsync({ groupId: rate.groupId, commission: normalized })
      if (normalized === null) setValue('')
      notify('Taxa atualizada. Vale para vendas confirmadas daqui em diante.')
    } catch (err) { setError(err.message) }
  }

  return <tr>
    <td>{rate.groupName}</td><td>{rate.groupRate}%</td>
    <td><input className="rate-input" inputMode="decimal" aria-label={`Taxa da loja para ${rate.groupName} (%)`} value={value}
      placeholder="—" onChange={event => setValue(event.target.value)} /></td>
    <td>{rate.effectiveRate}%</td>
    <td><button type="button" className="secondary-button" disabled={mutation.isPending || value === ''}
      aria-label={`Salvar taxa de ${rate.groupName}`} onClick={() => save(value)}>Salvar</button>
      {rate.storeRate !== null && <button type="button" className="inline-button" disabled={mutation.isPending}
        aria-label={`Usar a taxa do grupo ${rate.groupName}`} onClick={() => save(null)}>Usar a do grupo</button>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}</td>
  </tr>
}

function RatesPanel({ userId, store }) {
  const rates = useCommissionRates(userId, store.id, true)
  if (rates.isPending) return <p role="status">Carregando taxas...</p>
  if (rates.isError) return <QueryError query={rates} label="Não foi possível carregar as taxas de comissão" />
  if (rates.data.length === 0) return <p className="flow-empty">Nenhum grupo de produtos cadastrado.</p>
  return <>
    <p className="catalog-hint">A comissão usa a taxa própria da loja para o grupo; sem ela, a taxa do grupo. A taxa é congelada
      na confirmação da venda: mudanças só valem para vendas confirmadas depois.</p>
    <Table caption="Taxas de comissão" head={['Grupo', 'Taxa do grupo', 'Taxa da loja', 'Efetiva', 'Ações']}
      rows={rates.data.map(rate => <RateRow key={`${rate.groupId}-${rate.storeRate}`} userId={userId} store={store} rate={rate} />)} />
  </>
}

export default function ReportsPanel({ userId, store }) {
  const canRead = store.role === 'OWNER' || store.role === 'MANAGER'
  const [kind, setKind] = useState('by-day')
  const [salespersonId, setSalespersonId] = useState('')
  const [from, setFrom] = useState(monthStart)
  const [to, setTo] = useState(() => zoneDay(new Date()))
  const [year, setYear] = useState(() => zoneDay(new Date()).slice(0, 4))
  const [sku, setSku] = useState('')
  const [allStores, setAllStores] = useState(false)
  const [withBalance, setWithBalance] = useState(true)
  const [printing, setPrinting] = useState(false)
  const closePrint = useCallback(() => setPrinting(false), [])

  const chart = kind === 'chart'
  const tabular = kind in tableKinds
  const rates = kind === 'rates'
  const usesPeriod = !rates && !chart && kind !== 'stock-balance'
  const bySeller = kind === 'commission-detail' || kind === 'commission-by-group'
  const code = sku.trim().toUpperCase()
  const params = kind === 'stock-balance' ? { allStores, withBalance }
    : kind === 'product-history' ? { from, to, sku: code, allStores } : { from, to }
  const yearOk = /^\d{4}$/.test(year)
  const missing = usesPeriod && (!from || !to) ? 'Informe o período.'
    : kind === 'product-history' && !code ? 'Informe o código do produto.'
      : chart && !yearOk ? 'Informe o ano com 4 dígitos.' : ''

  const sellers = useSellers(userId, store.id, canRead && bySeller)
  const sales = useReport(userId, store.id, chart ? 'by-day' : kind, chart ? `${year}-01-01` : from,
    chart ? `${year}-12-31` : to, canRead && !rates && !tabular && !missing, bySeller ? salespersonId : '')
  const table = useTableReport(userId, store.id, kind, params, canRead && tabular && !missing)
  const report = tabular ? table : sales
  const ownerOnly = ['by-store', 'markup-by-store']
  const available = Object.entries({ ...kinds, ...tableKinds, chart: 'Gráfico de vendas por mês', rates: 'Taxas de comissão' })
    .filter(([key]) => store.role === 'OWNER' || !ownerOnly.includes(key))
  const title = available.find(([key]) => key === kind)?.[1]

  if (!canRead) {
    return <section className="reports-panel" aria-label="Relatórios">
      <div className="catalog-heading"><div><span className="section-eyebrow">VENDAS E COMISSÕES</span><h2>Relatórios</h2></div></div>
      <p className="catalog-hint">Relatórios incluem custos e comissões e estão disponíveis para proprietários e gerentes.</p>
    </section>
  }

  const salesTables = { 'by-day': DayTable, 'by-salesperson': SellerTable, 'by-store': StoreTable, payments: PaymentTable,
    'commission-detail': CommissionDetailTable, 'commission-by-group': CommissionGroupTable }
  const Sales = salesTables[kind]
  const empty = tabular ? report.data?.rows.length === 0 : report.data?.length === 0
  const content = () => {
    if (tabular) return <TableReportView report={report.data} caption={title} />
    if (chart) return <MonthlyChart days={report.data} year={year} />
    return <Sales rows={report.data} />
  }
  const period = usesPeriod ? `Período: ${isoDate(from)} a ${isoDate(to)}` : chart ? `Ano: ${year}` : ''

  return <section className="reports-panel" aria-label={`Relatórios de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">VENDAS, ESTOQUE E CONTAS</span><h2>Relatórios</h2>
        <p>Vendas consideram apenas as confirmadas. Dias no horário de Brasília.</p></div>
    </div>
    <FlowToolbar>
      <FlowField label="Relatório"><select value={kind} onChange={event => setKind(event.target.value)}>
        {available.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></FlowField>
      {bySeller && <FlowField label="Vendedor"><select value={salespersonId} onChange={event => setSalespersonId(event.target.value)}>
        <option value="">Todos os vendedores</option>
        {(sellers.data ?? []).map(seller => <option key={seller.id} value={seller.id}>{seller.name}</option>)}</select></FlowField>}
      {kind === 'product-history' && <FlowField label="Código do produto"><input type="search" maxLength={64} value={sku}
        onChange={event => setSku(event.target.value)} /></FlowField>}
      {usesPeriod && <>
        <FlowField label="De"><input type="date" value={from} max={to} onChange={event => setFrom(event.target.value)} /></FlowField>
        <FlowField label="Até"><input type="date" value={to} min={from} onChange={event => setTo(event.target.value)} /></FlowField>
      </>}
      {chart && <FlowField label="Ano"><input inputMode="numeric" maxLength={4} value={year}
        onChange={event => setYear(event.target.value)} /></FlowField>}
    </FlowToolbar>
    {kind === 'stock-balance' && <label className="flow-select"><input type="checkbox" checked={withBalance}
      onChange={event => setWithBalance(event.target.checked)} /> Somente produtos com saldo</label>}
    {store.role === 'OWNER' && (kind === 'stock-balance' || kind === 'product-history') && <label className="flow-select">
      <input type="checkbox" checked={allStores} onChange={event => setAllStores(event.target.checked)} /> Todas as lojas da empresa</label>}
    {rates ? <RatesPanel userId={userId} store={store} />
      : missing ? <p className="catalog-hint">{missing}</p>
        : report.isPending ? <p role="status">Carregando relatório...</p>
          : report.isError ? <QueryError query={report} label="Não foi possível carregar o relatório" />
            : empty && !tabular && !chart ? <p className="flow-empty">Nenhuma venda confirmada neste período.</p>
              : <>
                {!empty && <div className="flow-actions flow-batch">
                  <button type="button" className="secondary-button" onClick={() => setPrinting(true)}>Imprimir relatório</button>
                </div>}
                {content()}
                {printing && <PrintDocument userId={userId} store={store} title={title} onDone={closePrint}>
                  {period && <p className="print-note">{period}</p>}
                  {content()}
                </PrintDocument>}
              </>}
  </section>
}
