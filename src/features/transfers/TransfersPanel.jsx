import { useCallback, useEffect, useRef, useState } from 'react'
import Icon from '../../components/Icon'
import PrintDocument, { Signatures } from '../../components/PrintDocument'
import { EmptyItems, FlowFooter, ItemsHeader, ProductSearch, QtyStepper, RemoveButton, StatusBadge } from '../../components/flow'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { useProductSearch, useStores } from '../catalog/queries'
import { isoDate } from '../payments/format'
import { useCancelTransfer, useCreateTransfer, useTransfer, useTransfers } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'

const statusNames = { POSTED: 'Concluída', CANCELLED: 'Cancelada' }
const today = () => new Date().toLocaleDateString('sv-SE')

function NewTransfer({ userId, store, onCreated }) {
  const creation = useCreateTransfer(userId, store.id)
  const stores = useStores(userId)
  const otherStores = (stores.data?.pages.flatMap(page => page.content) ?? []).filter(item => item.id !== store.id)
  const [toStoreId, setToStoreId] = useState('')
  const [date, setDate] = useState(today)
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState([])
  const [productSearch, setProductSearch] = useState('')
  const [error, setError] = useState('')
  const searchInput = useRef(null)
  const found = useProductSearch(userId, store.id, productSearch.trim())
  const pending = creation.pendingOperation
  useUnsavedGuard(lines.length > 0 || toStoreId !== '')

  function addProduct(product) {
    setError('')
    setProductSearch('')
    searchInput.current?.focus()
    setLines(previous => previous.some(line => line.productId === product.id) ? previous
      : [...previous, { productId: product.id, name: product.name, sku: product.sku, quantity: '1' }])
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    if (!pending) {
      if (!toStoreId) return setError('Escolha a loja de destino.')
      if (!date) return setError('Informe a data da transferência.')
      if (lines.length === 0) return setError('Adicione ao menos um produto.')
      for (const line of lines) {
        if (!/^\d{1,7}$/.test(line.quantity) || Number(line.quantity) < 1) return setError(`Quantidade inválida em ${line.name}.`)
      }
    }
    try {
      const created = await creation.submit({
        toStoreId, transferDate: date, ...(notes.trim() && { notes: notes.trim() }),
        lines: lines.map(line => ({ productId: line.productId, quantity: Number(line.quantity) })),
      })
      onCreated(created)
    } catch (err) { setError(err.message) }
  }

  if (pending) {
    return <form className="customer-form" aria-label="Nova transferência" onSubmit={submit}>
      <p className="catalog-hint" role="status">Há uma transferência aguardando confirmação ({pending.lines.length} item(ns)).
        Confirme o mesmo envio para evitar movimentar o estoque duas vezes.</p>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Transferindo...' : 'Confirmar mesma transferência'}</button>
    </form>
  }

  const totalUnits = lines.reduce((sum, line) => sum + (/^\d{1,7}$/.test(line.quantity) ? Number(line.quantity) : 0), 0)
  const changeQuantity = (productId, quantity) =>
    setLines(previous => previous.map(item => item.productId === productId ? { ...item, quantity } : item))

  return <form className="customer-form flow-form" aria-label="Nova transferência" onSubmit={submit}>
    <fieldset disabled={creation.sending}>
      <div className="flow-route">
        <div className="flow-route-end"><span>Origem</span><strong>{store.name}</strong></div>
        <span className="flow-route-arrow" aria-hidden="true">→</span>
        <label className="flow-field"><span>Loja de destino</span>
          <select aria-label="Loja de destino" value={toStoreId} onChange={event => setToStoreId(event.target.value)}>
            <option value="">Escolha...</option>
            {otherStores.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select></label>
      </div>
      <div className="flow-meta">
        <label className="flow-field"><span>Data</span>
          <input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
        <label className="flow-field"><span>Observação (opcional)</span>
          <input maxLength={500} value={notes} placeholder="Ex.: reposição do depósito" onChange={event => setNotes(event.target.value)} /></label>
      </div>
      <ProductSearch value={productSearch} onChange={setProductSearch} results={found.data?.content} fetching={found.isFetching}
        onAdd={addProduct} addLabel={product => `Adicionar ${product.name} à transferência`}
        isAdded={product => lines.some(line => line.productId === product.id)} inputRef={searchInput} />
      {lines.length === 0
        ? <EmptyItems>Busque um produto acima. Pressione Enter para adicionar o primeiro resultado.</EmptyItems>
        : <>
          <ItemsHeader count={lines.length} />
          <ul className="flow-items" aria-label="Itens da transferência">
            {lines.map(line => <li key={line.productId} className="flow-item">
              <div className="flow-info"><strong>{line.name}</strong><span>{line.sku}</span></div>
              <QtyStepper name={line.name} value={line.quantity} onChange={quantity => changeQuantity(line.productId, quantity)} />
              <RemoveButton name={line.name} onClick={() => setLines(previous => previous.filter(item => item.productId !== line.productId))} />
            </li>)}</ul></>}
    </fieldset>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    <FlowFooter summary={toStoreId ? `Para ${otherStores.find(item => item.id === toStoreId)?.name ?? ''}` : 'Escolha o destino'}
      total={`${totalUnits} ${totalUnits === 1 ? 'unidade' : 'unidades'}`}>
      <button className="primary-button" type="submit" disabled={creation.sending}>{creation.sending ? 'Transferindo...' : 'Transferir'}</button>
    </FlowFooter>
  </form>
}

function Detail({ userId, store, id, onCancelled }) {
  const query = useTransfer(userId, store.id, id)
  const cancellation = useCancelTransfer(userId, store.id)
  const [asking, setAsking] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [printing, setPrinting] = useState(false)
  const closePrint = useCallback(() => setPrinting(false), [])

  async function cancel(event) {
    event.preventDefault()
    setError('')
    if (reason.trim().length < 2) return setError('Informe o motivo com pelo menos 2 caracteres.')
    try {
      await cancellation.mutateAsync({ id, reason: reason.trim() })
      onCancelled()
    } catch (err) { setError(err.message) }
  }

  if (query.isPending) return <p role="status">Carregando transferência...</p>
  if (query.isError) return <QueryError query={query} label="Não foi possível consultar a transferência" />
  const transfer = query.data
  const units = transfer.lines.reduce((sum, line) => sum + line.quantity, 0)
  return <section aria-label={`Transferência ${transfer.number}`}>
    <div className="flow-detail-head">
      <div className="flow-route">
        <div className="flow-route-end"><span>Origem</span><strong>{transfer.fromStoreName}</strong></div>
        <span className="flow-route-arrow" aria-hidden="true">→</span>
        <div className="flow-route-end"><span>Destino</span><strong>{transfer.toStoreName}</strong></div>
      </div>
      <div className="flow-detail-meta">
        <span><strong>Transferência nº {transfer.number}</strong></span>
        <span>{isoDate(transfer.transferDate)}</span>
        <StatusBadge negative={transfer.status === 'CANCELLED'}>{statusNames[transfer.status]}</StatusBadge>
        <span>{units} {units === 1 ? 'unidade' : 'unidades'}</span>
      </div>
      {transfer.notes && <p className="flow-hint">{transfer.notes}</p>}
      {transfer.status === 'CANCELLED' && <p className="flow-hint">Cancelada: {transfer.cancelReason}</p>}
    </div>
    <ul className="flow-items" aria-label="Itens da transferência">{transfer.lines.map(line => <li key={line.lineNo} className="flow-line">
      <div className="flow-info"><strong>{line.productName}</strong><span>{line.sku}</span></div>
      <b>{line.quantity} un.</b></li>)}</ul>
    <button type="button" className="secondary-button" style={{ marginTop: 16, marginRight: 8 }} onClick={() => setPrinting(true)}>Imprimir transferência</button>
    {printing && <PrintDocument userId={userId} store={store} title={`Transferência nº ${transfer.number}`} onDone={closePrint}>
      <section className="print-sheet">
        <h2>{transfer.fromStoreName} → {transfer.toStoreName}</h2>
        <p>Data: {isoDate(transfer.transferDate)} · {statusNames[transfer.status]}</p>
        {transfer.notes && <p className="print-note">Observação: {transfer.notes}</p>}
        <table><thead><tr><th>Código</th><th>Produto</th><th>Qtde</th><th>Conferido</th></tr></thead>
          <tbody>{transfer.lines.map(line => <tr key={line.lineNo}><td>{line.sku}</td><td>{line.productName}</td>
            <td>{line.quantity}</td><td /></tr>)}</tbody></table>
        <Signatures labels={['Expedido por', 'Transportado por', 'Recebido por']} />
      </section>
    </PrintDocument>}
    {transfer.status === 'POSTED' && !asking && <button type="button" className="secondary-button" style={{ marginTop: 16 }} onClick={() => setAsking(true)}>Cancelar transferência</button>}
    {asking && <form onSubmit={cancel} aria-label="Cancelar transferência" className="flow-cancel-box">
      <p className="flow-hint">O estoque volta para a origem. Só é possível se o destino ainda tiver as unidades; o custo médio do destino não é revertido.</p>
      <label className="flow-field"><span>Motivo</span><input maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      <div className="order-actions">
        <button type="submit" className="primary-button" disabled={cancellation.isPending}>{cancellation.isPending ? 'Cancelando...' : 'Confirmar cancelamento'}</button>
        <button type="button" className="secondary-button" disabled={cancellation.isPending} onClick={() => { setAsking(false); setError('') }}>Voltar</button>
      </div>
    </form>}
    {error && <div className="alert alert-error" role="alert" style={{ marginTop: 12 }}>{error}</div>}
  </section>
}

export default function TransfersPanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [creating, setCreating] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const notify = useToast()
  const transfers = useTransfers(userId, store.id, status, query, page, canWrite)

  useEffect(() => {
    const next = search.trim()
    if (next === query) return undefined
    const timer = setTimeout(() => { setQuery(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, query])

  if (!canWrite) {
    return <section className="receivables-panel" aria-label={`Transferências de ${store.name}`}>
      <div className="catalog-heading"><div><span className="section-eyebrow">ESTOQUE ENTRE LOJAS</span><h2>Transferências</h2>
        <p>Somente proprietário e gerente transferem estoque entre lojas.</p></div></div>
    </section>
  }

  return <section className="receivables-panel" aria-label={`Transferências de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">ESTOQUE ENTRE LOJAS</span><h2>Transferências</h2>
      <p>Movimenta mercadoria entre as lojas da empresa: baixa na origem e entrada no destino numa só operação.</p></div>
      <span className="team-icon"><Icon name="truck" size={28} /></span></div>
    <div className="flow-toolbar">
      <label className="flow-field"><span>Buscar transferência</span>
        <input type="search" maxLength={60} value={search} placeholder="Número ou loja" onChange={event => setSearch(event.target.value)} /></label>
      <label className="flow-field"><span>Situação</span>
        <select value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
          <option value="">Todas</option>
          <option value="POSTED">Concluídas</option>
          <option value="CANCELLED">Canceladas</option>
        </select></label>
      <button type="button" className="primary-button" onClick={() => setCreating(true)}>+ Nova transferência</button>
    </div>
    {transfers.isPending ? <p role="status">Carregando transferências...</p>
      : transfers.isError && !transfers.data ? <QueryError query={transfers} label="Não foi possível carregar as transferências" />
        : transfers.data.content.length === 0 ? <p className="empty-state">Nenhuma transferência nesta página.</p>
          : <ul className="flow-cards" aria-label="Transferências">{transfers.data.content.map(transfer => {
            const sent = transfer.fromStoreId === store.id
            return <li key={transfer.id} className="flow-card">
              <span className="flow-number">Nº {transfer.number}</span>
              <div className="flow-info">
                <strong><span className="flow-direction">{sent ? 'Enviada' : 'Recebida'}</span>
                  {sent ? `para ${transfer.toStoreName}` : `de ${transfer.fromStoreName}`}</strong>
                <span>{isoDate(transfer.transferDate)} · <StatusBadge negative={transfer.status === 'CANCELLED'}>{statusNames[transfer.status]}</StatusBadge></span></div>
              <button type="button" className="secondary-button" aria-label={`Abrir transferência ${transfer.number}`}
                onClick={() => setSelectedId(transfer.id)}>Abrir</button></li>
          })}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das transferências">
      <button type="button" className="secondary-button" disabled={page === 0 || transfers.isFetching}
        onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!transfers.data?.hasNext || transfers.isFetching}
        onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
    {creating && <Modal title="Nova transferência" onClose={() => setCreating(false)}>
      <NewTransfer userId={userId} store={store} onCreated={created => {
        notify(`Transferência ${created.number} concluída.`)
        setCreating(false)
      }} /></Modal>}
    {selectedId && <Modal title="Transferência de estoque" onClose={() => setSelectedId('')}>
      <Detail userId={userId} store={store} id={selectedId} onCancelled={() => { notify('Transferência cancelada.'); setSelectedId('') }} /></Modal>}
  </section>
}
