import { useCallback, useEffect, useState } from 'react'
import { getDispatchSheets } from '../../api'
import Icon from '../../components/Icon'
import PrintDocument from '../../components/PrintDocument'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField, FlowToolbar, StatusBadge } from '../../components/flow'
import { ServiceSheets } from '../deliveries/DispatchDocuments'
import { useAssemblers } from '../deliveries/queries'
import { isoDate, money } from '../payments/format'
import ServicesConfig from './ServicesConfig'
import ServicesReport from './ServicesReport'
import { useAssignService, useCancelService, useCompleteService, useServices, useServiceTypes } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'
import './services.css'

const statusNames = { OPEN: 'Em aberto', DONE: 'Concluído', CANCELLED: 'Cancelado' }
const today = () => new Date().toLocaleDateString('sv-SE')

function JobRow({ userId, store, job, providers, canWrite, selected, onToggle }) {
  const assign = useAssignService(userId, store.id)
  const complete = useCompleteService(userId, store.id)
  const cancel = useCancelService(userId, store.id)
  const notify = useToast()
  const [scheduling, setScheduling] = useState(false)
  const [providerId, setProviderId] = useState(job.providerId ?? '')
  const [date, setDate] = useState(job.scheduledDate ?? '')
  const [step, setStep] = useState('')
  const [error, setError] = useState('')
  const busy = assign.isPending || complete.isPending || cancel.isPending
  const label = `${job.typeName} de ${job.productName}`

  async function run(action, message) {
    setError('')
    try {
      await action()
      setScheduling(false)
      setStep('')
      notify(message)
    } catch (err) { setError(err.message) }
  }

  return <li className="flow-card service-card">
    <span className="flow-number"><b>#{job.orderNumber}</b><small>Venda</small></span>
    <div className="flow-info">
      <strong>{job.typeName} · {job.productName}<StatusBadge negative={job.status === 'CANCELLED'}>{statusNames[job.status]}</StatusBadge></strong>
      {job.status !== 'CANCELLED' && <label className="flow-select"><input type="checkbox" checked={selected} onChange={onToggle}
        aria-label={`Selecionar ${label} da venda ${job.orderNumber}`} /> <span>Imprimir</span></label>}
      <span>{job.quantity} un · {job.customerName ?? 'Consumidor final'} · SKU {job.sku}</span>
      <span>{job.providerName ? `Prestador: ${job.providerName}` : 'Sem prestador'}{job.scheduledDate && ` · agendado para ${isoDate(job.scheduledDate)}`}</span>
      {job.status === 'DONE' && <span className="flow-money">Base {money(job.baseAmount)} · comissão {job.commissionRate}% = {money(job.commissionAmount)}</span>}
    </div>
    {canWrite && job.status === 'OPEN' && !scheduling && !step && <div className="flow-actions">
      <button type="button" className="secondary-button" aria-label={`Agendar ${label}`} disabled={busy}
        onClick={() => setScheduling(true)}>{job.providerId ? 'Trocar prestador' : 'Agendar'}</button>
      <button type="button" className="primary-button" aria-label={`Concluir ${label}`} disabled={busy || !job.providerId}
        title={job.providerId ? undefined : 'Escolha o prestador antes de concluir'} onClick={() => setStep('complete')}>Concluir</button>
      <button type="button" className="secondary-button" aria-label={`Cancelar ${label}`} disabled={busy}
        onClick={() => setStep('cancel')}>Cancelar</button>
    </div>}
    {scheduling && <form className="flow-card-extra flow-pay" aria-label="Agendar serviço" onSubmit={event => {
      event.preventDefault()
      run(() => assign.mutateAsync({ id: job.id, version: job.version, providerId: providerId || null, scheduledDate: date || null }), 'Serviço agendado.')
    }}>
      <FlowField label="Prestador"><select aria-label="Prestador" value={providerId} onChange={event => setProviderId(event.target.value)}>
        <option value="">Escolha o prestador</option>
        {providers.map(provider => <option key={provider.id} value={provider.id}>{provider.name}</option>)}</select></FlowField>
      <FlowField label="Data"><input type="date" value={date} onChange={event => setDate(event.target.value)} /></FlowField>
      <div className="flow-actions">
        <button type="submit" className="primary-button" disabled={busy || !providerId}>{assign.isPending ? 'Salvando...' : 'Salvar'}</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => { setScheduling(false); setError('') }}>Voltar</button>
      </div>
    </form>}
    {step && <div className="flow-card-extra" role="group" aria-label={`Confirmar ${step === 'complete' ? 'conclusão' : 'cancelamento'} de ${label}`}>
      <p className="flow-hint">{step === 'complete'
        ? 'Concluir congela a comissão do prestador com as regras de hoje.' : 'O serviço sairá da lista de pendentes.'}</p>
      <div className="flow-actions">
        <button type="button" className="primary-button" disabled={busy} onClick={() => step === 'complete'
          ? run(() => complete.mutateAsync({ id: job.id, version: job.version }), 'Serviço concluído.')
          : run(() => cancel.mutateAsync({ id: job.id, version: job.version }), 'Serviço cancelado.')}>
          {step === 'complete' ? 'Confirmar conclusão' : 'Confirmar cancelamento'}</button>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => { setStep(''); setError('') }}>Voltar</button>
      </div>
    </div>}
    {error && <div className="alert alert-error flow-card-extra" role="alert">{error}</div>}
  </li>
}

function Jobs({ userId, store, canWrite }) {
  const [status, setStatus] = useState('OPEN')
  const [typeId, setTypeId] = useState('')
  const [providerId, setProviderId] = useState('')
  const [search, setSearch] = useState('')
  const [q, setQ] = useState('')
  const [page, setPage] = useState(0)
  const types = useServiceTypes(userId, store.id)
  const assemblers = useAssemblers(userId, store.id)
  const providers = (assemblers.data ?? []).filter(item => item.active)
  const jobs = useServices(userId, store.id, { status, typeId, providerId, q, page })
  const [selected, setSelected] = useState([])
  const [groups, setGroups] = useState(null)
  const [printing, setPrinting] = useState(false)
  const [error, setError] = useState('')
  const chosen = (jobs.data?.content ?? []).filter(job => selected.includes(job.id))
  const closePrint = useCallback(() => setGroups(null), [])

  // Uma folha por venda e prestador, como a ordem de montagem do legado.
  async function print() {
    setError('')
    setPrinting(true)
    try {
      const sheets = await getDispatchSheets(store.id, [...new Set(chosen.map(job => job.orderId))])
      const byKey = new Map()
      for (const job of chosen) {
        const key = `${job.orderId}|${job.providerName ?? ''}`
        if (!byKey.has(key)) byKey.set(key, { sheet: sheets.find(sheet => sheet.orderId === job.orderId), providerName: job.providerName, jobs: [] })
        byKey.get(key).jobs.push(job)
      }
      setGroups([...byKey.values()].filter(group => group.sheet)
        .sort((a, b) => (a.providerName ?? '').localeCompare(b.providerName ?? '') || a.sheet.orderNumber - b.sheet.orderNumber))
    } catch (err) { setError(err.message) }
    finally { setPrinting(false) }
  }

  useEffect(() => {
    const next = search.trim()
    if (next === q) return undefined
    const timer = setTimeout(() => { setQ(next); setPage(0) }, 300)
    return () => clearTimeout(timer)
  }, [search, q])

  return <>
    <FlowToolbar>
      <FlowField label="Situação"><select aria-label="Situação" value={status} onChange={event => { setStatus(event.target.value); setPage(0) }}>
        <option value="OPEN">Em aberto</option><option value="DONE">Concluídos</option>
        <option value="CANCELLED">Cancelados</option><option value="">Todos</option></select></FlowField>
      <FlowField label="Tipo"><select aria-label="Tipo" value={typeId} onChange={event => { setTypeId(event.target.value); setPage(0) }}>
        <option value="">Todos</option>{(types.data ?? []).map(type => <option key={type.id} value={type.id}>{type.name}</option>)}</select></FlowField>
      <FlowField label="Prestador"><select aria-label="Filtrar prestador" value={providerId} onChange={event => { setProviderId(event.target.value); setPage(0) }}>
        <option value="">Todos</option>{(assemblers.data ?? []).map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></FlowField>
      <FlowField label="Buscar"><input type="search" maxLength={60} value={search} placeholder="Produto, cliente ou nº da venda"
        onChange={event => setSearch(event.target.value)} /></FlowField>
    </FlowToolbar>
    {(jobs.data?.content.length ?? 0) > 0 && <div className="flow-actions flow-batch">
      <button type="button" className="secondary-button" disabled={printing || chosen.length === 0} onClick={print}>
        Imprimir ordem de serviço ({chosen.length})</button>
    </div>}
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {groups && <PrintDocument userId={userId} store={store} title="Ordem de serviço" onDone={closePrint}>
      <ServiceSheets groups={groups} /></PrintDocument>}
    {jobs.isPending ? <p role="status">Carregando serviços...</p>
      : jobs.isError && !jobs.data ? <QueryError query={jobs} label="Não foi possível carregar os serviços" />
        : jobs.data.content.length === 0 ? <p className="flow-empty">Nenhum serviço nesta página.</p>
          : <ul className="flow-cards" aria-label="Serviços">{jobs.data.content.map(job =>
            <JobRow key={`${job.id}-${job.version}`} userId={userId} store={store} job={job} providers={providers} canWrite={canWrite}
              selected={selected.includes(job.id)} onToggle={() => setSelected(previous => previous.includes(job.id)
                ? previous.filter(id => id !== job.id) : [...previous, job.id])} />)}</ul>}
    <nav className="catalog-pagination" aria-label="Páginas dos serviços">
      <button type="button" className="secondary-button" disabled={page === 0 || jobs.isFetching} onClick={() => setPage(value => value - 1)}>Página anterior</button>
      <span>Página {page + 1}</span>
      <button type="button" className="secondary-button" disabled={!jobs.data?.hasNext || jobs.isFetching} onClick={() => setPage(value => value + 1)}>Próxima página</button>
    </nav>
  </>
}

export default function ServicesPanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const [tab, setTab] = useState('jobs')
  const tabs = [['jobs', 'Serviços das vendas'], ...(canWrite ? [['report', 'Comissões'], ['config', 'Configuração']] : [])]
  return <section className="receivables-panel" aria-label={`Serviços de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">PÓS-VENDA</span><h2>Serviços</h2>
      <p>Montagem, instalação e outros serviços vendidos junto com os produtos. Eles surgem quando a venda é confirmada.</p></div>
      <span className="team-icon"><Icon name="truck" size={28} /></span></div>
    <div className="service-tabs" role="group" aria-label="Seções de serviços">
      {tabs.map(([key, label]) => <button key={key} type="button" className={tab === key ? 'primary-button' : 'secondary-button'}
        aria-pressed={tab === key} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    {tab === 'jobs' && <Jobs userId={userId} store={store} canWrite={canWrite} />}
    {tab === 'report' && canWrite && <ServicesReport userId={userId} store={store} today={today} />}
    {tab === 'config' && canWrite && <ServicesConfig userId={userId} store={store} />}
  </section>
}
