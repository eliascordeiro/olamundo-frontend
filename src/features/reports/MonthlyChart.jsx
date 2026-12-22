import { fromCents, money, serverCents } from '../payments/format'

const months = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

/** Gráfico de vendas do legado: total vendido em cada mês do ano, a partir das vendas por dia. */
export default function MonthlyChart({ days, year }) {
  const totals = months.map(() => 0n)
  for (const row of days) totals[Number(row.day.slice(5, 7)) - 1] += serverCents(row.total)
  const highest = totals.reduce((max, value) => value > max ? value : max, 0n)
  const sum = totals.reduce((total, value) => total + value, 0n)
  return <figure className="monthly-chart" aria-label={`Vendas por mês de ${year}`}>
    <ol>{totals.map((value, index) => <li key={months[index]}>
      <span>{months[index]}</span>
      <span className="monthly-bar"><i style={{ width: `${highest > 0n ? Number(value * 1000n / highest) / 10 : 0}%` }} /></span>
      <b>{money(fromCents(value))}</b>
    </li>)}</ol>
    <figcaption>Total de {year}: <strong>{money(fromCents(sum))}</strong></figcaption>
  </figure>
}
