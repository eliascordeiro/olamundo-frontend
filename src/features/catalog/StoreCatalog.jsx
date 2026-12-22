import { useEffect, useState } from 'react'
import { useCreateProduct, useCreateStore, usePriceHistory, useProducts, useStore, useStores, useUpdateProduct } from './queries'
import { useProductGroups } from '../groups/queries'
import StockPanel from '../inventory/StockPanel'
import QueryError from '../../components/QueryError'
import Modal from '../../components/Modal'
import { useUnsavedGuard } from '../../components/modalGuard'
import { useToast } from '../../components/toastContext'
import OrdersPanel, { priceText } from '../orders/OrdersPanel'
import { useCreateOrder, useOrderDraft } from '../orders/queries'
import StockLookup from '../inventory/StockLookup'
import '../../components/flow.css'
import Icon from '../../components/Icon'
import { RetailOverview } from '../retail/RetailPages'
import TeamPanel from '../team/TeamPanel'
import CustomersPanel from '../customers/CustomersPanel'
import SuppliersPanel from '../suppliers/SuppliersPanel'
import GroupsPanel from '../groups/GroupsPanel'
import ReceivablesPanel from '../payments/ReceivablesPanel'
import PayablesPanel from '../payables/PayablesPanel'
import ExpensesPanel from '../expenses/ExpensesPanel'
import StoreProfilePanel from '../storeprofile/StoreProfilePanel'
import ServicesPanel from '../services/ServicesPanel'
import CustomerReceiptsPanel from '../customerreceipts/CustomerReceiptsPanel'
import PurchasesPanel from '../purchases/PurchasesPanel'
import CashPanel from '../cash/CashPanel'
import PaymentMethodsPanel from '../payments/PaymentMethodsPanel'
import TransfersPanel from '../transfers/TransfersPanel'
import DeliveriesPanel from '../deliveries/DeliveriesPanel'
import ReportsPanel from '../reports/ReportsPanel'
import './catalog.css'

const roleNames = { OWNER: 'Proprietário', MANAGER: 'Gerente', STAFF: 'Colaborador' }
const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const emptyProduct = { name: '', sku: '', description: '', price: '', cost: '', ncm: '', cfop: '', groupId: '', subgroupId: '' }
const decimalText = value => value === null || value === undefined ? '' : Number(value).toFixed(2).replace('.', ',')
const fromProduct = product => ({
  name: product.name, sku: product.sku, description: product.description ?? '', price: decimalText(product.price),
  cost: decimalText(product.cost), ncm: product.ncm ?? '', cfop: product.cfop ?? '',
  groupId: product.groupId ?? '', subgroupId: product.subgroupId ?? '',
})
const MONEY_PATTERN = /^\d{1,10}(?:\.\d{1,2})?$/

function PriceHistory({ userId, storeId, productId }) {
  const history = usePriceHistory(userId, storeId, productId)
  if (history.isPending) return <p role="status">Carregando histórico de preços...</p>
  if (history.isError) return <QueryError query={history} label="Não foi possível carregar o histórico de preços" />
  if (history.data.length === 0) return <p className="catalog-hint">Sem alterações de preço ou custo.</p>
  return <ul className="price-history" aria-label="Histórico de preços">{history.data.map(change =>
    <li key={`${change.changedAt}-${change.newPrice}`}>
      <time dateTime={change.changedAt}>{new Date(change.changedAt).toLocaleString('pt-BR')}</time>
      <span>Preço {money.format(change.oldPrice)} → {money.format(change.newPrice)}</span>
      {(change.oldCost !== null || change.newCost !== null) && <span>Custo {change.oldCost === null ? '—' : money.format(change.oldCost)} → {change.newCost === null ? '—' : money.format(change.newCost)}</span>}
    </li>)}</ul>
}

function ProductForm({ userId, storeId, product = null, onSaved }) {
  const creation = useCreateProduct(userId, storeId)
  const edition = useUpdateProduct(userId, storeId, product?.id)
  const mutation = product ? edition : creation
  const groups = useProductGroups(userId, storeId)
  const initial = product ? fromProduct(product) : emptyProduct
  const [values, setValues] = useState(initial)
  const [error, setError] = useState('')
  useUnsavedGuard(JSON.stringify(values) !== JSON.stringify(initial))
  const subgroups = groups.data?.find(group => group.id === values.groupId)?.subgroups ?? []

  function field(name) {
    return {
      value: values[name],
      onChange: (event) => setValues((previous) => ({ ...previous, [name]: event.target.value })),
    }
  }

  async function submit(event) {
    event.preventDefault()
    setError('')
    const price = values.price.trim().replace(',', '.')
    const cost = values.cost.trim().replace(',', '.')
    if (!MONEY_PATTERN.test(price)) {
      setError('Informe um preço de 0 a 9.999.999.999,99, sem separador de milhar e com até duas casas decimais.')
      return
    }
    if (cost && !MONEY_PATTERN.test(cost)) {
      setError('Informe o custo sem separador de milhar e com até duas casas decimais.')
      return
    }
    // Preserve decimal text; monetary calculations belong to the backend.
    const data = {
      name: values.name.trim(),
      description: values.description.trim(),
      price,
      cost: cost || null,
      ncm: values.ncm.trim() || null,
      cfop: values.cfop.trim() || null,
      groupId: values.groupId || null,
      subgroupId: values.groupId && values.subgroupId ? values.subgroupId : null,
    }
    try {
      const saved = product
        ? await edition.mutateAsync({ ...data, version: product.version })
        : await creation.mutateAsync({ ...data, sku: values.sku.trim().toUpperCase() })
      if (!product) setValues(emptyProduct)
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    }
  }

  return <form id={product ? 'product-edit' : 'product-create'} className="product-form" onSubmit={submit}
    aria-label={product ? 'Editar produto' : 'Cadastrar produto'}>
    <fieldset disabled={mutation.isPending}>
      <div className="product-fields">
        <label>Nome do produto<input required minLength={2} maxLength={120} {...field('name')} /></label>
        <label>SKU<input required maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._\-]{0,63}"
          title="Letras, números, ponto, hífen ou sublinhado, começando por letra ou número."
          autoCapitalize="characters" readOnly={Boolean(product)} aria-describedby={product ? 'sku-help' : undefined}
          {...field('sku')} /></label>
        <label>Preço (R$)<input required inputMode="decimal" maxLength={13} placeholder="Ex.: 19,90"
          aria-describedby="price-help" {...field('price')} /></label>
        <label>Custo (R$)<input inputMode="decimal" maxLength={13} placeholder="Opcional" {...field('cost')} /></label>
        <label>NCM<input inputMode="numeric" maxLength={10} placeholder="Ex.: 9403.60.00"
          pattern="\d{4}\.?\d{2}\.?\d{2}" title="8 dígitos, com ou sem pontos." {...field('ncm')} /></label>
        <label>CFOP<input inputMode="numeric" maxLength={5} placeholder="Ex.: 5102"
          pattern="[1-7]\.?\d{3}" title="4 dígitos iniciando de 1 a 7." {...field('cfop')} /></label>
        <label>Grupo<select value={values.groupId} disabled={!groups.data}
          onChange={event => setValues(previous => ({ ...previous, groupId: event.target.value, subgroupId: '' }))}>
          <option value="">Sem grupo</option>
          {groups.data?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select></label>
        <label>Subgrupo<select disabled={!values.groupId || subgroups.length === 0} {...field('subgroupId')}>
          <option value="">Sem subgrupo</option>
          {subgroups.map(subgroup => <option key={subgroup.id} value={subgroup.id}>{subgroup.name}</option>)}
        </select></label>
      </div>
      {product && <p id="sku-help" className="catalog-hint">O SKU não pode ser alterado; vendas e estoque o referenciam.</p>}
      <p id="price-help" className="catalog-hint">Valores em reais, com até duas casas decimais. O custo é visível apenas para proprietários e gerentes.</p>
      {groups.isError && <p className="catalog-hint" role="status">Grupos indisponíveis no momento; o produto pode ser salvo sem grupo.</p>}
      <label>Descrição<textarea maxLength={2000} rows={3} {...field('description')} /></label>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <button className="primary-button" type="submit">
        {product
          ? (mutation.isPending ? 'Salvando produto...' : 'Salvar alterações')
          : (mutation.isPending ? 'Cadastrando produto...' : 'Cadastrar produto')}
      </button>
    </fieldset>
  </form>
}

function ProductCatalog({ userId, store, section, onSectionChange }) {
  const [page, setPage] = useState(0)
  const [stockProduct, setStockProduct] = useState(null)
  const [creatingProduct, setCreatingProduct] = useState(false)
  const [editingProduct, setEditingProduct] = useState(null)
  const notify = useToast()
  const [selectedOrderId, setSelectedOrderId] = useState('')
  const [orderError, setOrderError] = useState('')
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const draft = useOrderDraft(userId, store.id)
  const creation = useCreateOrder(userId, store.id)
  const products = useProducts(userId, store.id, page, term)

  // A busca vai ao servidor (todos os produtos da loja) depois de uma pausa na digitação.
  useEffect(() => {
    if (search.trim() === term) return undefined
    const timer = window.setTimeout(() => {
      setTerm(search.trim())
      setPage(0)
    }, 300)
    return () => window.clearTimeout(timer)
  }, [search, term])
  const canCreate = store.role === 'OWNER' || store.role === 'MANAGER'

  function showStock(product) {
    setStockProduct(product)
    onSectionChange('inventory')
  }

  function addToOrder(product) {
    setOrderError('')
    if (draft.items.some(item => item.productId === product.id)) {
      onSectionChange('orders')
      return
    }
    if (draft.items.length >= 50) {
      setOrderError('A venda aceita no máximo 50 produtos distintos.')
      return
    }
    draft.setItems(previous => [...previous, { productId: product.id, name: product.name, sku: product.sku, price: priceText(product.price),
      rule: product.discountRule, quantity: '1' }])
    onSectionChange('orders')
  }

  function pagination(label) {
    return <nav className="catalog-pagination" aria-label={`Páginas de ${label}`}>
      <button type="button" className="secondary-button" disabled={page === 0 || products.isFetching}
        onClick={() => setPage((current) => current - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button"
        disabled={products.isError || !products.data?.hasNext || products.isFetching}
        onClick={() => setPage((current) => current + 1)}>Próxima página</button>
    </nav>
  }

  function productList(label, action) {
    if (products.isPending) return <p role="status">Carregando produtos...</p>
    if (products.isError) return <QueryError query={products} label="Não foi possível carregar os produtos" />
    return <>
      <div className="product-toolbar"><label className="product-search">
        Buscar produto<input type="search" value={search} maxLength={100} placeholder="Nome do produto ou SKU"
          onChange={event => setSearch(event.target.value)} />
      </label><p className="catalog-hint">Busca em todos os produtos da loja, sem diferenciar acentos. Use várias palavras para refinar.</p></div>
      {products.data.content.length === 0 && <p className="flow-empty" role="status">{term
        ? `Nenhum produto encontrado para “${term}”.` : 'Nenhum produto nesta página.'}</p>}
      <ul className="product-list" aria-label={label}>{products.data.content.map((product) =>
      <li key={product.id}>
        <span className="product-tile-icon" aria-hidden="true"><Icon name="products" size={24} /></span>
        <div className="product-info"><h3>{product.name}</h3><span className="catalog-hint">SKU: {product.sku}{product.ncm ? ` · NCM ${product.ncm}` : ''}{product.groupName ? ` · ${product.groupName}${product.subgroupName ? ` / ${product.subgroupName}` : ''}` : ''}</span>
          {product.description && <p>{product.description}</p>}</div>
        {action(product)}
      </li>)}</ul>
    </>
  }

  if (section === 'overview') return <RetailOverview userId={userId} store={store} draftCount={draft.items.length} onSectionChange={onSectionChange}
    onOpenOrder={id => { setSelectedOrderId(id); onSectionChange('orders') }} />
  if (section === 'team') return <TeamPanel userId={userId} store={store} />
  if (section === 'customers') return <CustomersPanel userId={userId} store={store} />
  if (section === 'suppliers') return <SuppliersPanel userId={userId} store={store} />
  if (section === 'groups') return <GroupsPanel userId={userId} store={store} />
  if (section === 'receivables') return <ReceivablesPanel userId={userId} store={store} />
  if (section === 'payables') return <PayablesPanel userId={userId} store={store} />
  if (section === 'daily-expenses') return <ExpensesPanel userId={userId} store={store} />
  if (section === 'customer-receipts') return <CustomerReceiptsPanel userId={userId} store={store} />
  if (section === 'store-profile') return <StoreProfilePanel userId={userId} store={store} />
  if (section === 'services') return <ServicesPanel userId={userId} store={store} />
  if (section === 'purchases') return <PurchasesPanel userId={userId} store={store} />
  if (section === 'transfers') return <TransfersPanel userId={userId} store={store} />
  if (section === 'cash') return <CashPanel userId={userId} store={store} />
  if (section === 'payment-methods') return <PaymentMethodsPanel userId={userId} store={store} />
  if (section === 'deliveries') return <DeliveriesPanel userId={userId} store={store} />
  if (section === 'reports') return <ReportsPanel userId={userId} store={store} />

  if (section === 'catalog') return <section className="product-catalog" aria-label={`Catálogo de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">PRODUTOS E PREÇOS</span><h2>Catálogo</h2>
        <p>Confira o produto do atendimento e organize sua venda.</p></div>
      {canCreate && <button type="button" className="secondary-button" onClick={() => setCreatingProduct(true)}>Novo produto <Icon name="arrow" size={16} /></button>}
    </div>
    {!canCreate && <p className="catalog-hint">Seu acesso permite consultar produtos. O cadastro é feito por proprietários e gerentes.</p>}
    {productList(`Produtos do catálogo de ${store.name}`, (product) =>
      <div className="product-actions"><strong>{money.format(product.price)}</strong>
        <button type="button" className="secondary-button" aria-label={`Ver estoque de ${product.name}`}
          onClick={() => showStock(product)}>Estoque</button>
        {canCreate && <button type="button" className="secondary-button" aria-label={`Editar ${product.name}`}
          onClick={() => setEditingProduct(product)}>Editar</button>}
        <button type="button" className="secondary-button"
          aria-label={`Adicionar ${product.name} à venda`}
          disabled={creation.sending || Boolean(creation.pendingOperation)}
          onClick={() => addToOrder(product)}>Adicionar à venda</button></div>)}
    {orderError && <div className="alert alert-error" role="alert">{orderError}</div>}
    {products.data && pagination('catálogo')}
    {creatingProduct && <Modal title="Novo produto" onClose={() => setCreatingProduct(false)}>
      <ProductForm userId={userId} storeId={store.id} onSaved={() => {
        setCreatingProduct(false)
        notify('Produto cadastrado com sucesso.')
      }} /></Modal>}
    {editingProduct && <Modal title={`Editar — ${editingProduct.name}`} onClose={() => setEditingProduct(null)}>
      <ProductForm key={editingProduct.id} userId={userId} storeId={store.id} product={editingProduct} onSaved={() => {
        setEditingProduct(null)
        notify('Produto atualizado com sucesso.')
      }} />
      <h3>Histórico de preços</h3>
      <PriceHistory userId={userId} storeId={store.id} productId={editingProduct.id} /></Modal>}
  </section>

  if (section === 'inventory') return <section className="inventory-workspace" aria-label={`Estoque de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">SALDOS E MOVIMENTAÇÕES</span><h2>Estoque</h2>
        <p>Escolha um produto para consultar o saldo e o histórico.</p></div>
      <span className="store-role">{roleNames[store.role] ?? store.role}</span>
    </div>
    {productList(`Produtos para consultar estoque em ${store.name}`, (product) =>
      <div className="product-actions">
        <button type="button" className="secondary-button" aria-label={`Ver estoque de ${product.name}`}
          aria-pressed={stockProduct?.id === product.id} onClick={() => setStockProduct(product)}>
          {stockProduct?.id === product.id ? 'Selecionado' : 'Consultar estoque'}
        </button>
      </div>)}
    {stockProduct && <Modal title={`Estoque — ${stockProduct.name}`} onClose={() => setStockProduct(null)}>
      <StockPanel key={stockProduct.id} userId={userId} store={store} product={stockProduct} /></Modal>}
    {products.data && pagination('produtos')}
  </section>

  return <section className="orders-workspace" aria-label={`Vendas de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">OPERAÇÕES INTERNAS</span><h2>Vendas</h2>
        <p>Adicionar à venda não reserva estoque; a baixa ocorre ao confirmar a venda.</p></div>
      <span className="store-role">{roleNames[store.role] ?? store.role}</span>
    </div>
    <button type="button" className="secondary-button" onClick={() => onSectionChange('catalog')}>
      Adicionar produtos pelo catálogo
    </button>
    <OrdersPanel userId={userId} store={store} draft={draft} creation={creation}
      selectedId={selectedOrderId} onSelectOrder={setSelectedOrderId} />
  </section>
}

function SelectedStore({ userId, storeId, section, onSectionChange }) {
  const store = useStore(userId, storeId)
  if (store.isPending) return <p role="status">Verificando acesso à loja...</p>
  if (store.isError) return <QueryError query={store} label="Não foi possível acessar a loja" />
  return <>
    <StockLookup userId={userId} store={store.data} />
    <ProductCatalog userId={userId} store={store.data} section={section} onSectionChange={onSectionChange} />
  </>
}

function NewStoreForm({ userId, onCreated }) {
  const mutation = useCreateStore(userId)
  const [name, setName] = useState('')
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      const store = await mutation.mutateAsync(name.trim())
      setName('')
      onCreated(store.id)
    } catch (err) {
      setError(err.message)
    }
  }

  return <form className="product-form" aria-label="Criar loja" onSubmit={submit}>
    <h3>Nova loja</h3>
    <p className="catalog-hint">Você será o proprietário da loja e poderá cadastrar produtos, estoque e equipe nela.</p>
    <fieldset disabled={mutation.isPending}>
      <label>Nome da nova loja<input required minLength={2} maxLength={100}
        value={name} onChange={(event) => setName(event.target.value)} /></label>
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <button className="primary-button" type="submit">{mutation.isPending ? 'Criando loja...' : 'Criar loja'}</button>
    </fieldset>
  </form>
}

export default function StoreCatalog({ userId, section, onSectionChange, canCreateStore = false }) {
  const stores = useStores(userId)
  const [selectedId, setSelectedId] = useState('')
  const availableStores = stores.data?.pages.flatMap((page) => page.content) ?? []
  const noStores = !stores.isPending && !(stores.isError && !stores.data) && availableStores.length === 0

  return <section className="store-catalog" aria-label="Lojas e operações">
    <div className="store-context">
      <span className="store-context-icon"><Icon name="store" size={25} /></span>
      <div className="store-context-main"><span className="section-eyebrow">VOCÊ ESTÁ TRABALHANDO EM</span>
    {stores.isPending ? <p role="status">Carregando lojas...</p>
      : stores.isError && !stores.data ? <QueryError query={stores} label="Não foi possível carregar as lojas" />
        : <>
          {availableStores.length === 0
            ? <p className="flow-empty">{canCreateStore
              ? 'Você ainda não tem lojas. Crie a primeira abaixo.'
              : 'Você ainda não participa de uma loja. Solicite um vínculo ao proprietário.'}</p>
            : <label className="store-select">Loja ativa
              <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
                <option value="">Selecione uma loja</option>
                {availableStores.map((store) =>
                  <option key={store.id} value={store.id}>{store.name} — {roleNames[store.role] ?? store.role}</option>)}
              </select>
            </label>}
          {stores.isError && <QueryError query={stores} label="Não foi possível atualizar as lojas" />}
          <div className="store-actions">
            <button type="button" className="inline-button" disabled={stores.isFetching}
              onClick={() => stores.refetch()}>Atualizar lojas</button>
            {stores.hasNextPage && <button type="button" className="secondary-button"
              disabled={stores.isFetching} onClick={() => stores.fetchNextPage()}>
              {stores.isFetchingNextPage ? 'Carregando...' : 'Carregar mais lojas'}
            </button>}
          </div>
        </>}
      </div>
      <p className="store-context-note"><Icon name="shield" size={17} /> Produtos, estoque e vendas<br />isolados por loja e perfil.</p>
    </div>
    {canCreateStore && (noStores || !selectedId) && !stores.isPending && !(stores.isError && !stores.data) &&
      <NewStoreForm userId={userId} onCreated={setSelectedId} />}
    {!selectedId && !stores.isPending && !stores.isError && availableStores.length > 0 && <div className="store-start">
      <span className="welcome-icon"><Icon name="store" size={30} /></span>
      <h2>Qual loja vamos organizar hoje?</h2><p>Selecione uma loja acima para acessar suas operações.<br />Você verá somente os dados e ações permitidos para seu perfil.</p>
    </div>}
    {selectedId && <SelectedStore key={selectedId} userId={userId} storeId={selectedId}
      section={section} onSectionChange={onSectionChange} />}
  </section>
}
