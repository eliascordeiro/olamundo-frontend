import { useState } from 'react'
import QueryError from '../../components/QueryError'
import { FlowField, FlowToolbar } from '../../components/flow'
import { fromCents, isoDate, kindNames, money, serverCents } from '../payments/format'
import { useCashClosing } from './queries'
import '../reports/reports.css'
import './cash.css'

const zoneDay = date => date.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

function Card({ label, children, detail, className }) {
  return <li className={`cash-card${className ? ` ${className}` : ''}`}><span>{label}</span><strong>{children}</strong>{detail && <span>{detail}</span>}</li>
}

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`

export default function CashPanel({ userId, store }) {
  const canRead = store.role === 'OWNER' || store.role === 'MANAGER'
  const [maxDay] = useState(() => zoneDay(new Date()))
  const [date, setDate] = useState(maxDay)
  const closing = useCashClosing(userId, store.id, date, canRead)

  if (!canRead) {
    return <section className="cash-closing" aria-label="Caixa do dia">
      <div className="catalog-heading"><div><span className="section-eyebrow">FECHAMENTO</span><h2>Caixa do dia</h2></div></div>
      <p className="catalog-hint">O caixa do dia inclui valores recebidos e pagos e está disponível para proprietários e gerentes.</p>
    </section>
  }

  const data = closing.data
  const negative = data && serverCents(data.cashBalance) < 0n
  return <section className="cash-closing" aria-label={`Caixa do dia de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">FECHAMENTO</span><h2>Caixa do dia</h2>
      <p>Tudo o que entrou e saiu na loja no dia escolhido, no horário de Brasília.</p></div></div>
    <FlowToolbar>
      <FlowField label="Dia"><input type="date" value={date} max={maxDay} onChange={event => event.target.value && setDate(event.target.value)} /></FlowField>
      <button type="button" className="secondary-button" onClick={() => window.print()}>Imprimir fechamento</button>
    </FlowToolbar>
    {closing.isPending ? <p role="status">Carregando o fechamento...</p>
      : closing.isError && !data ? <QueryError query={closing} label="Não foi possível carregar o fechamento" />
        : <>
          {closing.isError && <QueryError query={closing} label="Não foi possível atualizar o fechamento" />}
          <p className="catalog-hint">Fechamento de {isoDate(data.day)}.</p>
          <ul className="cash-cards" aria-label="Resumo do dia">
            <Card label="Vendas confirmadas" detail={plural(data.sales.count, 'venda', 'vendas')}>{money(data.sales.amount)}</Card>
            <Card label="Recebido na hora" detail="Pagamentos à vista">{money(data.immediate)}</Card>
            <Card label="Carnês recebidos" detail={plural(data.receivablesReceived.count, 'parcela', 'parcelas')}>{money(data.receivablesReceived.amount)}</Card>
            <Card label="Contas pagas" detail={plural(data.payablesPaid.count, 'conta', 'contas')}>{money(data.payablesPaid.amount)}</Card>
            <Card label="Saldo do caixa" detail="À vista + carnês − contas pagas" className="cash-card-balance">
              <span className={negative ? 'cash-negative' : undefined}>{money(data.cashBalance)}</span></Card>
            <Card label="Vendas canceladas" detail={plural(data.cancelled.count, 'venda', 'vendas')}>{money(data.cancelled.amount)}</Card>
            <Card label="Rascunhos em aberto" detail={plural(data.drafts.count, 'venda', 'vendas')}>{money(data.drafts.amount)}</Card>
          </ul>
          <h3>Vendas por forma de pagamento</h3>
          {data.payments.length === 0 ? <p className="flow-empty">Nenhuma venda confirmada neste dia.</p>
            : <div className="report-table-wrap"><table className="report-table">
              <caption className="sr-only">Formas de pagamento do dia</caption>
              <thead><tr><th scope="col">Forma</th><th scope="col">Tipo</th><th scope="col">Pagamentos</th><th scope="col">Valor</th></tr></thead>
              <tbody>{data.payments.map(row => <tr key={row.methodName}><td>{row.methodName}</td><td>{kindNames[row.kind] ?? row.kind}</td>
                <td>{row.payments}</td><td>{money(row.amount)}</td></tr>)}</tbody>
              <tfoot><tr><td>Total</td><td /><td>{data.payments.reduce((sum, row) => sum + row.payments, 0)}</td>
                <td>{fromCents(data.payments.reduce((sum, row) => sum + serverCents(row.amount), 0n))}</td></tr></tfoot>
            </table></div>}
          <p className="catalog-hint">Cartão, financeira e carnê aparecem nas vendas, mas só entram no saldo quando o dinheiro é recebido.</p>
        </>}
  </section>
}
