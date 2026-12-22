import { useEffect, useId, useRef, useState } from 'react'
import { EmptyItems, FlowField, FlowToolbar, ItemsHeader, ProductSearch, QtyStepper, RemoveButton, StatusBadge } from '../../components/flow'
import Modal from '../../components/Modal'
import QueryError from '../../components/QueryError'
import { useProductSearch, useStores } from '../catalog/queries'
import { useCustomers } from '../customers/queries'
import PaymentsSection from '../payments/PaymentsSection'
import DeliverySection from '../deliveries/DeliverySection'
import SalePrint from './SalePrint'
import { discountExcess, lineLimit } from './discount'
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
  const [whole, cents = '00'] = String(value).split('.')
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${cents.padEnd(2, '0')}`
}

// The catalog returns prices as numbers; sales drafts keep decimal strings.
export const priceText = value => value == null ? value : centsText(toCents(value))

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
  if (order.isPending) return <p role="status">Carregando venda...</p>
  if (order.isError) return <QueryError query={order} label="Não foi possível consultar a venda" />
  const { summary, items } = order.data
  const excess = Number(summary.discountExcess) > 0

  async function confirm() {
    if (confirmation.sending || cancellation.pendingOperation) return
    setError('')
    try {
      await confirmation.mutateAsync(excess ? { authorizeDiscount: true } : {})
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

  return <section className="order-detail" aria-label={`Detalhes da venda ${summary.id}`}>
    <div className="flow-detail-head">
      <div className="flow-items-header"><h4>Venda nº {summary.number}</h4>
        <StatusBadge negative={summary.status === 'CANCELLED'}>{statusName(summary.status)}</StatusBadge></div>
      <p>Situação: <strong>{statusName(summary.status)}</strong></p>
      <p>Cliente: <strong>{summary.customerName ?? 'Consumidor final'}</strong>
        {summary.salespersonName && <> · Vendedor: <strong>{summary.salespersonName}</strong></>}</p>
      <p className="flow-hint">Criado em {date.format(new Date(summary.createdAt))} · Responsável (ID): {summary.createdBy} · Código interno: {summary.id}</p>
      <div className="flow-actions">
        <button type="button" className="secondary-button" disabled={order.isFetching || confirmation.sending}
          onClick={() => { setError(''); order.refresh() }}>Atualizar venda</button>
        <button type="button" className="secondary-button" onClick={() => window.print()}>Imprimir venda</button>
      </div>
    </div>
    <SalePrint userId={userId} store={store} order={order.data} />
    <ul className="flow-items">{items.map(item => <li key={item.productId} className="flow-line">
      <div className="flow-info"><strong>{item.productName}</strong><span>SKU: {item.sku} · {item.quantity} unidades</span>
      <span>Preço unitário: {money(item.unitPrice)}{Number(item.discount) > 0 && ` · Desconto: ${money(item.discount)}`} · Subtotal: {money(item.lineTotal)}</span>
      {item.exitStoreId && item.exitStoreId !== summary.storeId && <span>Saída do estoque: {item.exitStoreName ?? 'outra loja'}</span>}</div>
    </li>)}</ul>
    {Number(summary.freight) > 0 && <p>Frete: {money(summary.freight)}</p>}
    {Number(summary.discount) > 0 && <p>Descontos nos itens: {money(summary.discount)}</p>}
    <p className="order-total flow-money">Total da venda: <strong>{money(summary.total)}</strong></p>
    {summary.status !== 'CANCELLED' && <PaymentsSection userId={userId} store={store} order={order.data} />}
    {summary.status === 'CONFIRMED' && <DeliverySection userId={userId} store={store} order={order.data} />}
    {summary.status === 'CONFIRMED' && <p role="status">
      Estoque baixado. Confirmado em {date.format(new Date(summary.confirmedAt))} por {summary.confirmedBy}.
    </p>}
    {summary.discountAuthorizedBy && <p className="flow-hint">Desconto acima do limite autorizado por {summary.discountAuthorizedBy}.</p>}
    {excess && summary.status === 'DRAFT' && <p role="alert" className="alert alert-error">
      Desconto {money(summary.discountExcess)} acima do limite. {canWrite
        ? 'A confirmação registra você como quem autorizou.' : 'Peça a autorização do gerente.'}</p>}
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
      {!armed ? <button type="button" className="primary-button" onClick={() => setArmed(true)}>Confirmar venda</button>
        : <div className="order-actions">
          <button type="button" className="primary-button" disabled={confirmation.sending} onClick={confirm}>
            {confirmation.sending ? 'Confirmando venda...' : excess ? 'Autorizar desconto e baixar estoque' : 'Confirmar e baixar estoque'}
          </button>
          <button type="button" className="secondary-button" disabled={confirmation.sending}
            onClick={() => setArmed(false)}>Voltar sem confirmar</button>
        </div>}
    </>}
    {canWrite && summary.status !== 'CANCELLED' && <>
      {!cancelling && !cancellation.pendingOperation
        ? <button type="button" className="secondary-button" disabled={confirmation.sending}
          onClick={() => { setCancelling(true); setArmed(false); setError('') }}>Cancelar venda</button>
        : <form onSubmit={cancel} className="order-cancellation" aria-label="Cancelar venda">
          <p>{summary.status === 'CONFIRMED'
            ? 'Cancelar devolverá integralmente todos os itens ao estoque.'
            : 'Cancelar este rascunho não altera o estoque.'} Esta ação é definitiva e não faz reembolso financeiro.</p>
          <label htmlFor={reasonId}>Motivo do cancelamento</label>
          <textarea id={reasonId} required minLength={2} maxLength={500} value={cancellation.pendingOperation?.reason ?? reason}
            disabled={cancellation.sending || Boolean(cancellation.pendingOperation)}
            onChange={event => setReason(event.target.value)} />
          {cancellation.pendingOperation && <p className="catalog-hint">Cancelamento aguardando confirmação.
            Repita o mesmo envio; o motivo está preservado. Não haverá devolução duplicada.
            Após recarregar, consulte a situação da venda antes de tentar novamente.</p>}
          <div className="order-actions">
            <button type="submit" className="primary-button" disabled={cancellation.sending}>
              {cancellation.sending ? 'Cancelando venda...' : cancellation.pendingOperation
                ? 'Repetir mesmo cancelamento' : 'Confirmar cancelamento definitivo'}
            </button>
            {!cancellation.pendingOperation && <button type="button" className="secondary-button"
              disabled={cancellation.sending} onClick={() => { setCancelling(false); setError('') }}>Manter venda</button>}
          </div>
        </form>}
    </>}
    {error && <div role="alert" className="alert alert-error">{error}
      {' '}Use Atualizar venda para consultar a situação. Repetir a mesma operação não movimenta o estoque duas vezes.</div>}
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
  const [showOrders, setShowOrders] = useState(false)
  const ordersRef = useRef(null)
  const ordersListId = useId()
  const orders = useOrders(userId, store.id, page, { status: statusFilter, q: orderSearch.trim(), enabled: showOrders })

  // Ao expandir, leva o histórico para a vista sem o usuário precisar rolar.
  useEffect(() => {
    if (showOrders) ordersRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }, [showOrders])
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
      setError('A venda aceita no máximo 50 produtos distintos.')
      return
    }
    draft.setItems(previous => existing
      ? previous.map(item => item.productId === product.id
        ? { ...item, quantity: String(Math.min(Number(item.quantity) + 1 || 1, 2147483647)) } : item)
      : [...previous, { productId: product.id, name: product.name, sku: product.sku, price: priceText(product.price),
        rule: product.discountRule, quantity: '1' }])
    setProductSearch('')
  }

  const quantityOk = quantity => /^[1-9]\d{0,9}$/.test(quantity)
  const moneyOk = value => MONEY_PATTERN.test(normalizeMoney(value ?? ''))
  const pricedLines = draft.items.map(item => {
    if (item.price == null || !quantityOk(item.quantity)) return { item, gross: null, limit: null, discountCents: 0n }
    const gross = toCents(item.price) * BigInt(item.quantity)
    const limit = lineLimit(item.rule, gross)
    const typed = item.discount?.trim()
    const discountCents = typed ? (moneyOk(typed) ? toCents(typed) : 0n) : limit?.pauta ? limit.cents : 0n
    return { item, gross, limit, discountCents }
  })
  const estimate = pricedLines.reduce((sum, line) => line.gross == null ? sum : sum + line.gross - line.discountCents, 0n)
    + (moneyOk(freight) ? toCents(freight) : 0n)
  const overLimit = discountExcess(pricedLines)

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

  return <section className="orders-panel" aria-label={`Vendas de ${store.name}`}>
    <h3 className="visually-hidden">Vendas — {store.name}</h3>
    <p className="flow-hint">Cliente e vendedor são opcionais (consumidor final). O rascunho guarda os preços atuais do catálogo,
      mas não reserva estoque; pagamentos são registrados na venda e a nota fiscal é emitida fora deste módulo. Confira os valores antes de confirmar.</p>
    <form className="flow-form" onSubmit={save} aria-label="Criar venda">
      <h4>Nova venda</h4>
      <fieldset className="flow-fieldset" disabled={locked}>
        <div className="flow-section">
          <h3>Cliente e vendedor</h3>
          <div className="flow-fields">
            <FlowField label="Buscar cliente"><input type="search" maxLength={120} value={customerSearch} placeholder="Nome, CPF/CNPJ ou telefone"
              onChange={event => setCustomerSearch(event.target.value)} /></FlowField>
            <FlowField label="Cliente"><select value={customerId} onChange={event => setCustomerId(event.target.value)}>
              <option value="">Consumidor final</option>
              {customerId && !customerOptions.some(customer => customer.id === customerId)
                && <option value={customerId}>Cliente selecionado</option>}
              {customerOptions.map(customer => <option key={customer.id} value={customer.id}>{customer.name}</option>)}
            </select></FlowField>
            {canWrite ? <FlowField label="Vendedor"><select value={salespersonId} onChange={event => setSalespersonId(event.target.value)}>
              <option value="">Sem vendedor</option>
              {activeSalespeople.map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select></FlowField>
              : <p className="flow-hint">A venda é lançada em seu nome. Confirmação e cancelamento ficam com o gerente.</p>}
            <FlowField label="Frete (R$)"><input inputMode="decimal" maxLength={13} placeholder="Opcional" value={freight}
              onChange={event => setFreight(event.target.value)} /></FlowField>
          </div>
        </div>
        <ProductSearch value={productSearch} onChange={setProductSearch} results={found.data?.content} fetching={found.isPending || found.isFetching}
          onAdd={addProduct} addLabel={product => `Incluir ${product.name} na venda`}
          isAdded={product => draft.items.some(item => item.productId === product.id)} />
        <ItemsHeader count={draft.items.length} />
        {draft.items.length === 0 ? <EmptyItems>Busque um produto acima ou use o catálogo para montar a venda.</EmptyItems>
          : <ul className="flow-items" aria-label="Itens da venda">{pricedLines.map(({ item, limit }) => <li key={item.productId} className="flow-item with-cost">
            <div className="flow-info"><strong>{item.name}</strong>
              <span>SKU: {item.sku}{item.price != null && ` · ${money(item.price)}`}</span>
              {item.price != null && quantityOk(item.quantity)
                && <span className="flow-subtotal">Subtotal: {money(centsText(toCents(item.price) * BigInt(item.quantity)))}</span>}
              {limit && <span>{limit.pauta ? `Desconto de pauta: ${money(centsText(limit.cents))} (automático)`
                : `Desconto até ${money(centsText(limit.cents))}`}</span>}</div>
            <label className="flow-cost"><span>Desconto em {item.name} (R$)</span>
              <input inputMode="decimal" maxLength={13} placeholder={limit?.pauta ? 'Automático' : 'Opcional'} value={item.discount ?? ''}
                onChange={event => draft.setItems(previous => previous.map(line => line.productId === item.productId
                  ? { ...line, discount: event.target.value } : line))} /></label>
            <QtyStepper name={item.name} value={item.quantity}
              onChange={quantity => draft.setItems(previous => previous.map(line => line.productId === item.productId
                ? { ...line, quantity } : line))} />
            <RemoveButton name={`${item.name} da venda`}
              onClick={() => draft.setItems(previous => previous.filter(line => line.productId !== item.productId))} />
            {otherStores.length > 0 && <label className="flow-cost flow-card-extra">Saída do estoque de {item.name}
              <select value={item.exitStoreId ?? ''} onChange={event => draft.setItems(previous => previous.map(line =>
                line.productId === item.productId ? { ...line, exitStoreId: event.target.value } : line))}>
                <option value="">Esta loja</option>
                {otherStores.map(other => <option key={other.id} value={other.id}>{other.name}</option>)}
              </select></label>}
          </li>)}</ul>}
      </fieldset>
      {creation.pendingOperation && <p className="flow-hint">
        Criação aguardando confirmação. Repita o mesmo envio sem criar outra venda.
        {' '}Identificador: {creation.pendingOperation.requestId}.
        Não recarregue; se já recarregou após uma falha, confira a lista de vendas antes de criar outro.
      </p>}
      {error && <div role="alert" className="alert alert-error">{error}</div>}
      {overLimit > 0n && <p className="alert alert-error" role="status">
        Desconto {money(centsText(overLimit))} acima do limite: a confirmação exigirá autorização do gerente.</p>}
      <div className="flow-footer">
        <p className="flow-total" role="status">Total estimado: <strong>{draft.items.length > 0 ? money(centsText(estimate)) : 'R$ 0,00'}</strong></p>
        <button type="submit" className="primary-button" data-hotkey="save-draft" title="Atalho: F9"
          disabled={creation.sending || (!draft.items.length && !creation.pendingOperation)}>
          {creation.sending ? 'Salvando venda...' : creation.pendingOperation ? 'Confirmar mesmo rascunho' : 'Salvar rascunho da venda'}
        </button>
      </div>
    </form>
    <div className="flow-items-header orders-history-header" ref={ordersRef}><h4>Vendas da loja</h4>
      <div className="orders-history-actions">
        {showOrders && <button type="button" className="secondary-button" disabled={orders.isFetching}
          onClick={() => orders.refetch()}>Atualizar vendas</button>}
        <button type="button" className="secondary-button" aria-expanded={showOrders} aria-controls={ordersListId}
          onClick={() => setShowOrders(value => !value)}>{showOrders ? 'Ocultar vendas da loja' : 'Ver vendas da loja'}</button>
      </div></div>
    {showOrders && <div id={ordersListId}>
    <FlowToolbar>
      <FlowField label="Buscar venda"><input type="search" maxLength={100} value={orderSearch} placeholder="Nº da venda ou nome do cliente"
        onChange={event => { setOrderSearch(event.target.value); setPage(0) }} /></FlowField>
      <FlowField label="Situação"><select value={statusFilter} onChange={event => { setStatusFilter(event.target.value); setPage(0) }}>
        <option value="">Todas</option><option value="DRAFT">Rascunho</option>
        <option value="CONFIRMED">Confirmado</option><option value="CANCELLED">Cancelado</option></select></FlowField>
    </FlowToolbar>
    {orders.isPending ? <p role="status">Carregando vendas...</p>
      : orders.isError ? <QueryError query={orders} label="Não foi possível listar as vendas" />
        : orders.data.content.length === 0 ? <p className="flow-empty">Nenhuma venda nesta página.</p>
          : <ul className="flow-cards">{orders.data.content.map(order => <li key={order.id} className="flow-card">
            <span className="flow-number">#{order.number}</span>
            <div className="flow-info">
              <strong>Venda nº {order.number}<StatusBadge negative={order.status === 'CANCELLED'}>{statusName(order.status)}</StatusBadge></strong>
              <span>{order.customerName ?? 'Consumidor final'} · {date.format(new Date(order.createdAt))}</span>
              <span className="flow-money">{money(order.total)}</span>
            </div>
            <button type="button" className="secondary-button" onClick={() => onSelectOrder(order.id)}
              aria-label={`Ver venda ${order.id}`}>Ver venda nº {order.number}</button>
          </li>)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas das vendas">
      <button type="button" className="secondary-button" disabled={page === 0 || orders.isFetching}
        onClick={() => setPage(value => value - 1)}>Vendas anteriores</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button"
        disabled={orders.isError || !orders.data?.hasNext || orders.isFetching}
        onClick={() => setPage(value => value + 1)}>Próximas vendas</button>
    </nav>
    </div>}
    {selectedId && <Modal title="Venda" onClose={() => onSelectOrder('')}>
      <OrderDetail key={selectedId} userId={userId} store={store} orderId={selectedId} /></Modal>}
  </section>
}
