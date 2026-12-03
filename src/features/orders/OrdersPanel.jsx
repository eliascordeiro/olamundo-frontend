import { useId, useState } from 'react'
import Modal from '../../components/Modal'
import QueryError from '../../components/QueryError'
import { useProductSearch, useStores } from '../catalog/queries'
import { useCustomers } from '../customers/queries'
import PaymentsSection from '../payments/PaymentsSection'
import DeliverySection from '../deliveries/DeliverySection'
import { useCancelOrder, useConfirmOrder, useOrder, useOrders, useSellers } from './queries'
import './orders.css'

const MONEY_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/
const normalizeMoney = value => value.trim().replace(',', '.')

const toCents = text => {
  const [whole, cents = ''] = String(text || '0').trim().replace(',', '.').split('.')
  return BigInt(whole || '0') * 100n + BigInt(cents.padEnd(2, '0').slice(0, 2) || '0')
}
const centsText = cents => `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`

const date = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const statusName = status => ({ DRAFT: 'Rascunho', CONFIRMED: 'Confirmado', CANCELLED: 'Cancelado' })[status] ?? status

// Order monetary fields are decimal strings; keep all digits, including totals beyond Number's precision.
function money(value) {
  const [whole, cents] = value.split('.')
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${cents}`
}

function OrderDetail({ userId, store, orderId }) {
  const order = useOrder(userId, store.id, orderId)
  const confirmation = useConfirmOrder(userId, store.id, orderId)
  const cancellation = useCancelOrder(userId, store.id, orderId)
  const [armed, setArmed] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const reasonId = useId()
  const [error, setError] = useState('')
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  if (order.isPending) return <p role="status">Carregando pedido...</p>
  if (order.isError) return <QueryError query={order} label="Não foi possível consultar o pedido" />
  const { summary, items } = order.data

  async function confirm() {
    if (confirmation.sending || cancellation.pendingOperation) return
    setError('')
    try {
      await confirmation.mutateAsync()
      setArmed(false)
    } catch (err) { setError(err.message) }
  }

  async function cancel(event) {
    event.preventDefault()
    if (cancellation.sending) return
    setError('')
    const normalizedReason = (cancellation.pendingOperation?.reason ?? reason).trim()
    if (normalizedReason.length < 2 || normalizedReason.length > 500) {
      setError('Informe motivo de cancelamento de 2 a 500 caracteres.')
      return
    }
    try {
      await cancellation.submit({ reason: normalizedReason })
      setCancelling(false)
      setArmed(false)
      setReason('')
    } catch (err) { setError(err.message) }
  }

  return <section className="order-detail" aria-label={`Detalhes do pedido ${summary.id}`}>
    <h4>Venda nº {summary.number}</h4>
    <p className="catalog-hint">Código interno: {summary.id}</p>
    <button type="button" className="inline-button" disabled={order.isFetching || confirmation.sending}
      onClick={() => { setError(''); order.refresh() }}>Atualizar pedido</button>
    <button type="button" className="inline-button" onClick={() => window.print()}>Imprimir pedido</button>
    <p>Situação: <strong>{statusName(summary.status)}</strong></p>
    <p>Criado em {date.format(new Date(summary.createdAt))} · Responsável (ID): {summary.createdBy}</p>
    <p>Cliente: <strong>{summary.customerName ?? 'Consumidor final'}</strong>
      {summary.salespersonName && <> · Vendedor: <strong>{summary.salespersonName}</strong></>}</p>
    <ul>{items.map(item => <li key={item.productId}>
      <strong>{item.productName}</strong> · SKU: {item.sku} · {item.quantity} unidades
      <span>Preço unitário: {money(item.unitPrice)}{Number(item.discount) > 0 && ` · Desconto: ${money(item.discount)}`} · Subtotal: {money(item.lineTotal)}</span>
      {item.exitStoreId && item.exitStoreId !== summary.storeId && <span>Saída do estoque: {item.exitStoreName ?? 'outra loja'}</span>}
    </li>)}</ul>
    {Number(summary.freight) > 0 && <p>Frete: {money(summary.freight)}</p>}
    {Number(summary.discount) > 0 && <p>Descontos nos itens: {money(summary.discount)}</p>}
    <p className="order-total">Total do pedido: <strong>{money(summary.total)}</strong></p>
    {summary.status !== 'CANCELLED' && <PaymentsSection userId={userId} store={store} order={order.data} />}
    {summary.status === 'CONFIRMED' && <DeliverySection userId={userId} store={store} order={order.data} />}
    {summary.status === 'CONFIRMED' && <p role="status">
      Estoque baixado. Confirmado em {date.format(new Date(summary.confirmedAt))} por {summary.confirmedBy}.
    </p>}
    {summary.status === 'CANCELLED' && <div role="status">
      <p>Cancelado em {date.format(new Date(summary.cancelledAt))} por {summary.cancelledBy}.</p>
      <p>Motivo: {summary.cancellationReason}</p>
      {summary.confirmedAt ? <p>Estoque devolvido integralmente. Confirmação anterior em
        {' '}{date.format(new Date(summary.confirmedAt))} por {summary.confirmedBy}.</p>
        : <p>Rascunho cancelado sem movimentar estoque.</p>}
      <p>Cancelamento definitivo, sem reabertura. Não representa reembolso financeiro.</p>
    </div>}
    {canWrite && summary.status === 'DRAFT' && !cancelling && !cancellation.pendingOperation && <>
      <p className="catalog-hint">Confirmar baixa o estoque de todos os itens. Não é pagamento.
        Um cancelamento posterior devolve integralmente essas unidades.</p>
      {!armed ? <button type="button" className="primary-button" onClick={() => setArmed(true)}>Confirmar pedido</button>
        : <div className="order-actions">
          <button type="button" className="primary-button" disabled={confirmation.sending} onClick={confirm}>
            {confirmation.sending ? 'Confirmando pedido...' : 'Confirmar e baixar estoque'}
          </button>
          <button type="button" className="secondary-button" disabled={confirmation.sending}
            onClick={() => setArmed(false)}>Voltar sem confirmar</button>
        </div>}
    </>}
    {canWrite && summary.status !== 'CANCELLED' && <>
      {!cancelling && !cancellation.pendingOperation
        ? <button type="button" className="secondary-button" disabled={confirmation.sending}
          onClick={() => { setCancelling(true); setArmed(false); setError('') }}>Cancelar pedido</button>
        : <form onSubmit={cancel} className="order-cancellation" aria-label="Cancelar pedido">
          <p>{summary.status === 'CONFIRMED'
            ? 'Cancelar devolverá integralmente todos os itens ao estoque.'
            : 'Cancelar este rascunho não altera o estoque.'} Esta ação é definitiva e não faz reembolso financeiro.</p>
          <label htmlFor={reasonId}>Motivo do cancelamento</label>
          <textarea id={reasonId} required minLength={2} maxLength={500} value={cancellation.pendingOperation?.reason ?? reason}
            disabled={cancellation.sending || Boolean(cancellation.pendingOperation)}
            onChange={event => setReason(event.target.value)} />
          {cancellation.pendingOperation && <p className="catalog-hint">Cancelamento aguardando confirmação.
            Repita o mesmo envio; o motivo está preservado. Não haverá devolução duplicada.
            Após recarregar, consulte a situação do pedido antes de tentar novamente.</p>}
          <div className="order-actions">
            <button type="submit" className="primary-button" disabled={cancellation.sending}>
              {cancellation.sending ? 'Cancelando pedido...' : cancellation.pendingOperation
                ? 'Repetir mesmo cancelamento' : 'Confirmar cancelamento definitivo'}
            </button>
            {!cancellation.pendingOperation && <button type="button" className="secondary-button"
              disabled={cancellation.sending} onClick={() => { setCancelling(false); setError('') }}>Manter pedido</button>}
          </div>
        </form>}
    </>}
    {error && <div role="alert" className="alert alert-error">{error}
      {' '}Use Atualizar pedido para consultar a situação. Repetir a mesma operação não movimenta o estoque duas vezes.</div>}
  </section>
}

export default function OrdersPanel({ userId, store, draft, creation, selectedId, onSelectOrder }) {
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')
  const [customerSearch, setCustomerSearch] = useState('')
  const [customerId, setCustomerId] = useState('')
  const [salespersonId, setSalespersonId] = useState('')
  const [freight, setFreight] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [orderSearch, setOrderSearch] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const orders = useOrders(userId, store.id, page, { status: statusFilter, q: orderSearch.trim() })
  const found = useProductSearch(userId, store.id, productSearch.trim())
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const locked = creation.sending || Boolean(creation.pendingOperation)
  const customers = useCustomers(userId, store.id, customerSearch.trim(), 0)
  const salespeople = useSellers(userId, store.id, canWrite)
  const allStores = useStores(userId)
  const otherStores = (allStores.data?.pages.flatMap(page => page.content) ?? []).filter(item => item.id !== store.id)
  const customerOptions = customers.data?.content ?? []
  const activeSalespeople = salespeople.data ?? []

  function addProduct(product) {
    setError('')
    const existing = draft.items.find(item => item.productId === product.id)
    if (!existing && draft.items.length >= 50) {
      setError('O pedido aceita no máximo 50 produtos distintos.')
      return
    }
    draft.setItems(previous => existing
      ? previous.map(item => item.productId === product.id
        ? { ...item, quantity: String(Math.min(Number(item.quantity) + 1 || 1, 2147483647)) } : item)
      : [...previous, { productId: product.id, name: product.name, sku: product.sku, price: product.price, quantity: '1' }])
    setProductSearch('')
  }

  function searchKey(event) {
    if (event.key !== 'Enter') return
    event.preventDefault()
    const results = found.data?.content ?? []
    const term = productSearch.trim().toLowerCase()
    const match = results.find(product => product.sku.toLowerCase() === term) ?? (results.length === 1 ? results[0] : null)
    if (match) addProduct(match)
  }

  const quantityOk = quantity => /^[1-9]\d{0,9}$/.test(quantity)
  const estimate = draft.items.reduce((sum, item) => {
    if (item.price == null || !quantityOk(item.quantity)) return sum
    const line = toCents(item.price) * BigInt(item.quantity) - (MONEY_PATTERN.test(normalizeMoney(item.discount ?? '')) ? toCents(item.discount) : 0n)
    return sum + line
  }, 0n) + (MONEY_PATTERN.test(normalizeMoney(freight)) ? toCents(freight) : 0n)

  async function save(event) {
    event.preventDefault()
    if (creation.sending) return
    setError('')
    if (!creation.pendingOperation) {
      if (draft.items.length === 0 || draft.items.length > 50
        || draft.items.some(item => !/^[1-9]\d{0,9}$/.test(item.quantity) || Number(item.quantity) > 2147483647)) {
        setError('Selecione de 1 a 50 produtos e quantidades inteiras de 1 a 2147483647.')
        return
      }
      if ((freight.trim() && !MONEY_PATTERN.test(normalizeMoney(freight)))
        || draft.items.some(item => item.discount?.trim() && !MONEY_PATTERN.test(normalizeMoney(item.discount)))) {
        setError('Frete e descontos devem ser valores em reais com até duas casas decimais.')
        return
      }
    }
    try {
      const order = await creation.submit({
        ...(customerId && { customerId }),
        ...(salespersonId && { salespersonId }),
        ...(freight.trim() && { freight: normalizeMoney(freight) }),
        items: draft.items.map(item => ({
          productId: item.productId, quantity: item.quantity,
          ...(item.discount?.trim() && { discount: normalizeMoney(item.discount) }),
          ...(item.exitStoreId && { exitStoreId: item.exitStoreId }),
        })),
      })
      setCustomerId('')
      setSalespersonId('')
      setFreight('')
      onSelectOrder(order.summary.id)
    } catch (err) { setError(err.message) }
  }

  return <section className="orders-panel" aria-label={`Pedidos de ${store.name}`}>
    <h3>Pedidos e vendas — {store.name}</h3>
    <p className="catalog-hint">Cliente e vendedor são opcionais (consumidor final). O rascunho guarda os preços atuais do catálogo,
      mas não reserva estoque; pagamentos são registrados no pedido e a nota fiscal é emitida fora deste módulo. Confira os valores antes de confirmar.</p>
    <form onSubmit={save} aria-label="Criar pedido">
      <h4>Novo pedido</h4>
      <fieldset disabled={locked}>
        <div className="order-sale-fields">
          <label>Buscar cliente<input type="search" maxLength={120} value={customerSearch} placeholder="Nome, CPF/CNPJ ou telefone"
            onChange={event => setCustomerSearch(event.target.value)} /></label>
          <label>Cliente<select value={customerId} onChange={event => setCustomerId(event.target.value)}>
            <option value="">Consumidor final</option>
            {customerId && !customerOptions.some(customer => customer.id === customerId)
              && <option value={customerId}>Cliente selecionado</option>}
            {customerOptions.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
          </select></label>
          {canWrite ? <label>Vendedor<select value={salespersonId} onChange={event => setSalespersonId(event.target.value)}>
            <option value="">Sem vendedor</option>
            {activeSalespeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
          </select></label>
            : <p className="catalog-hint">A venda é lançada em seu nome. Confirmação e cancelamento ficam com o gerente.</p>}
          <label>Frete (R$)<input inputMode="decimal" maxLength={13} placeholder="Opcional" value={freight}
            onChange={event => setFreight(event.target.value)} /></label>
        </div>
        <div className="order-quick-add">
          <label>Adicionar produto<input type="search" maxLength={100} value={productSearch} placeholder="Código (SKU) ou nome; Enter adiciona"
            onChange={event => setProductSearch(event.target.value)} onKeyDown={searchKey} /></label>
          {productSearch.trim().length >= 2 && (found.isPending ? <p role="status">Buscando produtos...</p>
            : found.isError ? <p role="alert">Não foi possível buscar produtos.</p>
              : found.data.content.length === 0 ? <p role="status">Nenhum produto encontrado.</p>
                : <ul className="order-search-results" aria-label="Resultados da busca de produtos">{found.data.content.map(product => <li key={product.id}>
                  <span>{product.name} · SKU: {product.sku} · {money(product.price)}</span>
                  <button type="button" className="secondary-button" aria-label={`Incluir ${product.name} no pedido`}
                    onClick={() => addProduct(product)}>Incluir</button></li>)}</ul>)}
        </div>
        {draft.items.length === 0 ? <p>Busque um produto acima ou use o catálogo para montar o pedido.</p>
          : draft.items.map(item => <div key={item.productId} className="order-draft-item">
            <span>{item.name} · SKU: {item.sku}{item.price != null && quantityOk(item.quantity)
              && ` · Subtotal: ${money(centsText(toCents(item.price) * BigInt(item.quantity)))}`}</span>
            <label>Quantidade de {item.name}<input required inputMode="numeric" maxLength={10} value={item.quantity}
              onChange={event => draft.setItems(previous => previous.map(line => line.productId === item.productId
                ? { ...line, quantity: event.target.value } : line))} /></label>
            <label>Desconto em {item.name} (R$)<input inputMode="decimal" maxLength={13} placeholder="Opcional" value={item.discount ?? ''}
              onChange={event => draft.setItems(previous => previous.map(line => line.productId === item.productId
                ? { ...line, discount: event.target.value } : line))} /></label>
            {otherStores.length > 0 && <label>Saída do estoque de {item.name}
              <select value={item.exitStoreId ?? ''} onChange={event => draft.setItems(previous => previous.map(line =>
                line.productId === item.productId ? { ...line, exitStoreId: event.target.value } : line))}>
                <option value="">Esta loja</option>
                {otherStores.map(other => <option key={other.id} value={other.id}>{other.name}</option>)}
              </select></label>}
            <button type="button" className="secondary-button"
              onClick={() => draft.setItems(previous => previous.filter(line => line.productId !== item.productId))}
              aria-label={`Remover ${item.name} do pedido`}>Remover</button>
          </div>)}
      </fieldset>
      {draft.items.length > 0 && <p className="order-total" role="status">Total estimado: <strong>{money(centsText(estimate))}</strong></p>}
      {creation.pendingOperation && <p className="catalog-hint">
        Criação aguardando confirmação. Repita o mesmo envio sem criar outro pedido.
        {' '}Identificador: {creation.pendingOperation.requestId}.
        Não recarregue; se já recarregou após uma falha, confira a lista de pedidos antes de criar outro.
      </p>}
      <button type="submit" className="primary-button" disabled={creation.sending || (!draft.items.length && !creation.pendingOperation)}>
        {creation.sending ? 'Salvando pedido...' : creation.pendingOperation ? 'Confirmar mesmo rascunho' : 'Salvar rascunho do pedido'}
      </button>
      {error && <div role="alert" className="alert alert-error">{error}</div>}
    </form>
    <div className="order-filters">
      <label>Buscar venda<input type="search" maxLength={100} value={orderSearch} placeholder="Nº da venda ou nome do cliente"
        onChange={event => { setOrderSearch(event.target.value); setPage(0) }} /></label>
      <label>Situação<select value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(0) }}>
        <option value="">Todas</option><option value="DRAFT">Rascunho</option>
        <option value="CONFIRMED">Confirmado</option><option value="CANCELLED">Cancelado</option></select></label>
    </div>
    <div className="order-actions"><h4>Pedidos da loja</h4>
      <button type="button" className="inline-button" disabled={orders.isFetching}
        onClick={() => orders.refetch()}>Atualizar pedidos</button></div>
    {orders.isPending ? <p role="status">Carregando pedidos...</p>
      : orders.isError ? <QueryError query={orders} label="Não foi possível listar os pedidos" />
        : orders.data.content.length === 0 ? <p>Nenhum pedido nesta página.</p>
          : <ul className="orders-list">{orders.data.content.map(order => <li key={order.id}>
            <span><strong>Venda nº {order.number}</strong> · {statusName(order.status)} · {money(order.total)}{order.customerName ? ` · ${order.customerName}` : ''} · {date.format(new Date(order.createdAt))}</span>
            <button type="button" className="secondary-button" onClick={() => onSelectOrder(order.id)}
              aria-label={`Ver pedido ${order.id}`}>Ver venda nº {order.number}</button>
          </li>)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas dos pedidos">
      <button type="button" className="secondary-button" disabled={page === 0 || orders.isFetching}
        onClick={() => setPage(value => value - 1)}>Pedidos anteriores</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button"
        disabled={orders.isError || !orders.data?.hasNext || orders.isFetching}
        onClick={() => setPage(value => value + 1)}>Próximos pedidos</button>
    </nav>
    {selectedId && <Modal title="Pedido" onClose={() => onSelectOrder('')}>
      <OrderDetail key={selectedId} userId={userId} store={store} orderId={selectedId} /></Modal>}
  </section>
}
