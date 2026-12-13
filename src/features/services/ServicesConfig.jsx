import { useEffect, useState } from 'react'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField } from '../../components/flow'
import { useAssemblers } from '../deliveries/queries'
import {
  useCreateProvider, useCreateServiceType, useMarkServiceProduct, useSaveServiceRate, useServiceProducts, useServiceRates,
  useServiceTypes, useUpdateProvider, useUpdateServiceType,
} from './queries'

const percentPattern = /^\d{1,3}(?:\.\d{1,2})?$/
const normalize = value => String(value).trim().replace(',', '.')

function RateRow({ userId, store, typeId, rate }) {
  const save = useSaveServiceRate(userId, store.id)
  const notify = useToast()
  const [discount, setDiscount] = useState(String(rate.discount).replace('.', ','))
  const [commission, setCommission] = useState(String(rate.commission).replace('.', ','))
  const [error, setError] = useState('')

  async function submit(event) {
    event.preventDefault()
    setError('')
    const values = { discount: normalize(discount), commission: normalize(commission) }
    if (!percentPattern.test(values.discount) || !percentPattern.test(values.commission)
      || Number(values.discount) > 100 || Number(values.commission) > 100) {
      return setError('Informe de 0 a 100, com até duas casas decimais.')
    }
    try {
      await save.mutateAsync({ typeId, groupId: rate.groupId, ...values })
      notify('Regra salva. Vale para serviços concluídos daqui em diante.')
    } catch (err) { setError(err.message) }
  }

  return <tr>
    <td>{rate.groupName}</td>
    <td><input className="service-rate-input" inputMode="decimal" aria-label={`Desconto da base de ${rate.groupName} (%)`} value={discount}
      onChange={event => setDiscount(event.target.value)} /></td>
    <td><input className="service-rate-input" inputMode="decimal" aria-label={`Comissão de ${rate.groupName} (%)`} value={commission}
      onChange={event => setCommission(event.target.value)} /></td>
    <td><button type="button" className="secondary-button" disabled={save.isPending} aria-label={`Salvar regra de ${rate.groupName}`}
      onClick={submit}>Salvar</button>{error && <div className="alert alert-error" role="alert">{error}</div>}</td>
  </tr>
}

function Rates({ userId, store, type }) {
  const rates = useServiceRates(userId, store.id, type.id)
  if (rates.isPending) return <p role="status">Carregando regras...</p>
  if (rates.isError && !rates.data) return <QueryError query={rates} label="Não foi possível carregar as regras" />
  if (rates.data.length === 0) return <p className="flow-empty">Nenhum grupo de produtos cadastrado.</p>
  return <>
    <p className="flow-hint">Como no sistema antigo: a base do prestador é o preço de tabela com o desconto do grupo; a comissão é a
      porcentagem do grupo sobre essa base. Ex.: preço 1.000, desconto 32%, comissão 6,5% → base 680,00 e comissão 44,20.</p>
    <div className="report-table-wrap"><table className="report-table">
      <caption className="sr-only">Regras de {type.name} por grupo</caption>
      <thead><tr><th scope="col">Grupo</th><th scope="col">Desconto da base (%)</th><th scope="col">Comissão (%)</th><th scope="col">Ação</th></tr></thead>
      <tbody>{rates.data.map(rate => <RateRow key={`${rate.groupId}-${rate.discount}-${rate.commission}`} userId={userId} store={store}
        typeId={type.id} rate={rate} />)}</tbody></table></div>
  </>
}

function Products({ userId, store, type }) {
  const mark = useMarkServiceProduct(userId, store.id)
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const [error, setError] = useState('')
  const products = useServiceProducts(userId, store.id, type.id, q, page)

  useEffect(() => {
    const next = search.trim()
    if (next === q) return undefined
    const timer = setTimeout(() => { setQ(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, q])

  async function toggle(product, enabled) {
    setError('')
    try { await mark.mutateAsync({ typeId: type.id, productId: product.productId, enabled }) } catch (err) { setError(err.message) }
  }

  return <>
    <p className="flow-hint">Marque os produtos que exigem {type.name.toLowerCase()}. Ao confirmar uma venda com eles, o serviço aparece na lista de pendentes.</p>
    <FlowField label="Buscar produto"><input type="search" maxLength={60} value={search} placeholder="Nome ou SKU"
      onChange={event => setSearch(event.target.value)} /></FlowField>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {products.isPending ? <p role="status">Carregando produtos...</p>
      : products.isError && !products.data ? <QueryError query={products} label="Não foi possível carregar os produtos" />
        : products.data.content.length === 0 ? <p className="flow-empty">Nenhum produto encontrado.</p>
          : <ul className="flow-items" aria-label={`Produtos para ${type.name}`}>{products.data.content.map(product =>
            <li key={product.productId} className="service-product"><label>
              <input type="checkbox" checked={product.enabled} disabled={mark.isPending} onChange={event => toggle(product, event.target.checked)}
                aria-label={`${type.name} em ${product.name}`} /> </label>
              <span>{product.name}<small>SKU {product.sku}{product.groupName && ` · ${product.groupName}`}</small></span></li>)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas dos produtos">
      <button type="button" className="secondary-button" disabled={page === 0 || products.isFetching} onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!products.data?.hasNext || products.isFetching} onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
  </>
}

function Providers({ userId, store }) {
  const providers = useAssemblers(userId, store.id)
  const creation = useCreateProvider(userId, store.id)
  const update = useUpdateProvider(userId, store.id)
  const notify = useToast()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [error, setError] = useState('')
  const pending = creation.pendingOperation

  async function add(event) {
    event.preventDefault()
    setError('')
    if (!pending && name.trim().length < 2) return setError('Informe o nome com pelo menos 2 caracteres.')
    try {
      await creation.submit({ name: name.trim(), ...(phone.trim() && { phone: phone.trim() }) })
      setName('')
      setPhone('')
      notify('Prestador cadastrado.')
    } catch (err) { setError(err.message) }
  }

  async function toggle(provider) {
    setError('')
    try {
      await update.mutateAsync({ id: provider.id, version: provider.version, name: provider.name, phone: provider.phone ?? null, active: !provider.active })
    } catch (err) { setError(err.message) }
  }

  return <>
    <form className="flow-form" aria-label="Cadastrar prestador" onSubmit={add}>
      <fieldset className="flow-fieldset" disabled={creation.sending || Boolean(pending)}>
        <div className="flow-fields">
          <FlowField label="Nome do prestador"><input maxLength={60} value={pending ? pending.name : name} onChange={event => setName(event.target.value)} /></FlowField>
          <FlowField label="Telefone"><input maxLength={20} value={pending ? pending.phone ?? '' : phone} onChange={event => setPhone(event.target.value)} /></FlowField>
          <button className="primary-button" type="submit" disabled={creation.sending}>{pending ? 'Confirmar mesmo cadastro' : 'Cadastrar'}</button>
        </div>
      </fieldset>
    </form>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {providers.isPending ? <p role="status">Carregando prestadores...</p>
      : providers.isError && !providers.data ? <QueryError query={providers} label="Não foi possível carregar os prestadores" />
        : <ul className="flow-items" aria-label="Prestadores">{providers.data.map(provider => <li key={`${provider.id}-${provider.version}`} className="service-product">
          <span>{provider.name}<small>{provider.phone ?? 'Sem telefone'} · {provider.active ? 'Ativo' : 'Inativo'}</small></span>
          <button type="button" className="secondary-button" disabled={update.isPending} aria-label={`${provider.active ? 'Inativar' : 'Reativar'} ${provider.name}`}
            onClick={() => toggle(provider)}>{provider.active ? 'Inativar' : 'Reativar'}</button></li>)}</ul>}
  </>
}

function Types({ userId, store, types, selected, onSelect }) {
  const creation = useCreateServiceType(userId, store.id)
  const update = useUpdateServiceType(userId, store.id)
  const notify = useToast()
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const pending = creation.pendingOperation
  const current = types.find(type => type.id === selected)

  async function add(event) {
    event.preventDefault()
    setError('')
    if (!pending && name.trim().length < 2) return setError('Informe o nome com pelo menos 2 caracteres.')
    try {
      const created = await creation.submit({ name: name.trim() })
      setName('')
      onSelect(created.id)
      notify('Tipo de serviço criado.')
    } catch (err) { setError(err.message) }
  }

  async function toggle() {
    setError('')
    try { await update.mutateAsync({ id: current.id, version: current.version, name: current.name, active: !current.active }) } catch (err) { setError(err.message) }
  }

  return <>
    <div className="flow-fields">
      <FlowField label="Tipo de serviço"><select aria-label="Tipo de serviço" value={selected} onChange={event => onSelect(event.target.value)}>
        {types.map(type => <option key={type.id} value={type.id}>{type.name}{!type.active && ' (inativo)'}</option>)}</select></FlowField>
      {current && <button type="button" className="secondary-button" disabled={update.isPending} onClick={toggle}>
        {current.active ? 'Inativar este tipo' : 'Reativar este tipo'}</button>}
    </div>
    <form className="flow-form" aria-label="Novo tipo de serviço" onSubmit={add}>
      <fieldset className="flow-fieldset" disabled={creation.sending || Boolean(pending)}>
        <div className="flow-fields">
          <FlowField label="Novo tipo (ex.: Instalação, Medição)"><input maxLength={40} value={pending ? pending.name : name}
            onChange={event => setName(event.target.value)} /></FlowField>
          <button className="primary-button" type="submit" disabled={creation.sending}>{pending ? 'Confirmar mesmo cadastro' : 'Criar tipo'}</button>
        </div>
      </fieldset>
    </form>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
  </>
}

export default function ServicesConfig({ userId, store }) {
  const types = useServiceTypes(userId, store.id)
  const [selected, setSelected] = useState('')
  const list = types.data ?? []
  const type = list.find(item => item.id === selected) ?? list[0]

  if (types.isPending) return <p role="status">Carregando configuração...</p>
  if (types.isError && !types.data) return <QueryError query={types} label="Não foi possível carregar os tipos de serviço" />
  return <div className="service-config-grid">
    <section className="service-block" aria-label="Tipos de serviço"><h3>Tipos de serviço</h3>
      <Types userId={userId} store={store} types={list} selected={type?.id ?? ''} onSelect={setSelected} /></section>
    {type && <section className="service-block" aria-label={`Regras de ${type.name}`}><h3>Regras de comissão — {type.name}</h3>
      <Rates userId={userId} store={store} type={type} /></section>}
    {type && <section className="service-block" aria-label={`Produtos com ${type.name}`}><h3>Produtos que exigem {type.name.toLowerCase()}</h3>
      <Products userId={userId} store={store} type={type} /></section>}
    <section className="service-block" aria-label="Prestadores"><h3>Prestadores</h3>
      <Providers userId={userId} store={store} /></section>
  </div>
}
