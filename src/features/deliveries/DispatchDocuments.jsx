import { isoDate } from '../payments/format'
import { addressLine } from './format'
import { Signatures } from '../../components/PrintDocument'

const phones = sheet => [sheet.mobile, sheet.phone].filter(Boolean).join(' · ')

export function CustomerLines({ sheet }) {
  return <>
    <p><strong>{sheet.customerName ?? 'Consumidor final'}</strong>{phones(sheet) && ` · Telefone: ${phones(sheet)}`}</p>
    <p>{sheet.street ? `${addressLine(sheet)}${sheet.zip ? ` · CEP ${sheet.zip}` : ''}` : 'Sem endereço cadastrado'}</p>
    {sheet.notes && <p className="print-note">Observação: {sheet.notes}</p>}
  </>
}

/** Romaneio de entregas: um bloco por venda, com conferência e assinatura do cliente. */
export function DeliverySheets({ sheets }) {
  return sheets.map(sheet => <section key={sheet.orderId} className="print-sheet" aria-label={`Entrega da venda ${sheet.orderNumber}`}>
    <h2>Venda nº {sheet.orderNumber}{sheet.scheduledDate && ` · entrega em ${isoDate(sheet.scheduledDate)}`}</h2>
    <CustomerLines sheet={sheet} />
    <table><thead><tr><th>Código</th><th>Produto</th><th>Qtde</th><th>Saída</th><th>Conferido</th></tr></thead>
      <tbody>{sheet.items.map(item => <tr key={item.productId}><td>{item.sku}</td><td>{item.productName}</td>
        <td>{item.quantity}</td><td>{item.exitStoreName ?? 'Esta loja'}</td><td /></tr>)}</tbody></table>
    <Signatures labels={['Entregador', 'Recebido por']} />
  </section>)
}

/** Ordem de serviço (montagem, instalação...) por venda e prestador, com a declaração de satisfação do cliente. */
export function ServiceSheets({ groups }) {
  return groups.map(({ sheet, providerName, jobs }) => <section key={`${sheet.orderId}-${providerName}`} className="print-sheet"
    aria-label={`Ordem de serviço da venda ${sheet.orderNumber}`}>
    <h2>Venda nº {sheet.orderNumber} · Prestador: {providerName ?? '________________'}</h2>
    <CustomerLines sheet={sheet} />
    <table><thead><tr><th>Código</th><th>Produto</th><th>Qtde</th><th>Serviço</th><th>Agendado</th></tr></thead>
      <tbody>{jobs.map(job => <tr key={job.id}><td>{job.sku}</td><td>{job.productName}</td><td>{job.quantity}</td>
        <td>{job.typeName}</td><td>{job.scheduledDate ? isoDate(job.scheduledDate) : ''}</td></tr>)}</tbody></table>
    <p className="print-note">Declaro que os produtos acima estão em perfeito estado e que estou plenamente satisfeito(a) com o serviço.</p>
    <p className="print-note">Data da entrega: ____/____/______ · Data do serviço: ____/____/______</p>
    <Signatures labels={['Prestador', `Assinatura de ${sheet.customerName ?? 'cliente'}`]} />
  </section>)
}
