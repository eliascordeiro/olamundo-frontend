import { useCallback, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { getCustomerHistory } from '../../api'
import PrintDocument from '../../components/PrintDocument'
import QueryError from '../../components/QueryError'
import TableReportView from '../reports/TableReportView'

function History({ userId, store, customerId, name }) {
  const [printing, setPrinting] = useState(false)
  const closePrint = useCallback(() => setPrinting(false), [])
  const query = useQuery({
    queryKey: ['customer-history', userId, store.id, customerId],
    queryFn: ({ signal }) => getCustomerHistory(store.id, customerId, { signal }),
    staleTime: 0,
  })
  if (query.isPending) return <p role="status">Carregando histórico...</p>
  if (query.isError) return <QueryError query={query} label="Não foi possível consultar o histórico" />
  return <>
    {query.data.rows.length > 0 && <div className="flow-actions flow-batch">
      <button type="button" className="secondary-button" onClick={() => setPrinting(true)}>Imprimir histórico</button>
    </div>}
    <TableReportView report={query.data} caption={`Compras de ${name}`} />
    {printing && <PrintDocument userId={userId} store={store} title="Histórico do cliente" onDone={closePrint}>
      <p className="print-note">{name}</p>
      <TableReportView report={query.data} caption={`Compras de ${name}`} />
    </PrintDocument>}
  </>
}

/** Histórico de compras do cliente em todas as lojas (tecla F6 do legado). */
export default function PurchaseHistory(props) {
  const [open, setOpen] = useState(false)
  return <section className="purchase-history" aria-label="Histórico de compras">
    <button type="button" className="secondary-button" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      {open ? 'Ocultar histórico de compras' : 'Histórico de compras'}</button>
    {open && <History {...props} />}
  </section>
}
