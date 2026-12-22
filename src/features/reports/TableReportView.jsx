import { isoDate, money } from '../payments/format'
import './reports.css'

const formats = {
  money: value => money(value),
  date: value => isoDate(value),
  markup: value => `${String(value).replace('.', ',')}%`,
}

const cell = (value, type) => value == null || value === '' ? '—' : formats[type]?.(value) ?? String(value)

export default function TableReportView({ report, caption }) {
  if (report.rows.length === 0) return <p className="flow-empty">Nada encontrado para este filtro.</p>
  const numeric = type => type !== 'text' && type !== 'date' ? 'num' : undefined
  return <>
    <div className="report-table-wrap"><table className="report-table report-generic">
      <caption className="sr-only">{caption}</caption>
      <thead><tr>{report.columns.map((column, index) => <th key={index} scope="col" className={numeric(column.type)}>{column.label}</th>)}</tr></thead>
      <tbody>{report.rows.map((row, line) => <tr key={line}>{row.map((value, index) =>
        <td key={index} className={numeric(report.columns[index].type)}>{cell(value, report.columns[index].type)}</td>)}</tr>)}</tbody>
      {report.totals?.some(value => value != null) && <tfoot><tr>{report.totals.map((value, index) =>
        <td key={index} className={numeric(report.columns[index].type)}>
          {index === 0 && value == null ? 'Total' : value == null ? '' : cell(value, report.columns[index].type)}</td>)}</tr></tfoot>}
    </table></div>
    {report.note && <p className="catalog-hint">{report.note}</p>}
  </>
}
