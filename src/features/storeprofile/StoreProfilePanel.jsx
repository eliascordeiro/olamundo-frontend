import { useState } from 'react'
import Icon from '../../components/Icon'
import QueryError from '../../components/QueryError'
import { useToast } from '../../components/toastContext'
import { FlowField, FlowFooter } from '../../components/flow'
import { useSaveStoreProfile, useStoreProfile } from './queries'
import '../payments/payments.css'
import '../customers/customers.css'

const fields = ['legalName', 'cnpj', 'stateRegistration', 'phone', 'whatsapp', 'email', 'zip', 'street', 'number',
  'complement', 'neighborhood', 'city', 'state']
const toValues = profile => ({ ...Object.fromEntries(fields.map(name => [name, profile[name] ?? ''])),
  terms: Array.from({ length: 6 }, (_, index) => profile.terms?.[index] ?? '') })

function ProfileForm({ userId, store, profile, canWrite }) {
  const save = useSaveStoreProfile(userId, store.id)
  const notify = useToast()
  const [values, setValues] = useState(() => toValues(profile))
  const [error, setError] = useState('')
  const set = (name, value) => setValues(previous => ({ ...previous, [name]: value }))
  const input = (name, label, props = {}) => <FlowField label={label}>
    <input value={values[name]} disabled={!canWrite} onChange={event => set(name, event.target.value)} {...props} /></FlowField>

  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      await save.mutateAsync({ ...Object.fromEntries(fields.map(name => [name, values[name].trim() || null])),
        terms: values.terms.map(line => line.trim()).filter(Boolean) })
      notify('Dados da loja salvos.')
    } catch (err) { setError(err.message) }
  }

  return <form className="flow-form" aria-label="Dados da loja" onSubmit={submit}>
    <fieldset className="flow-fieldset" disabled={save.isPending}>
      <div className="flow-section"><h3>Empresa</h3>
        <div className="flow-fields">
          {input('legalName', 'Razão social', { maxLength: 120 })}
          {input('cnpj', 'CNPJ', { maxLength: 18, inputMode: 'numeric' })}
          {input('stateRegistration', 'Inscrição estadual', { maxLength: 20 })}
        </div></div>
      <div className="flow-section"><h3>Contato</h3>
        <div className="flow-fields three">
          {input('phone', 'Telefone', { maxLength: 20 })}
          {input('whatsapp', 'WhatsApp', { maxLength: 20 })}
          {input('email', 'E-mail', { maxLength: 254, type: 'email' })}
        </div></div>
      <div className="flow-section"><h3>Endereço</h3>
        <div className="flow-fields three">
          {input('zip', 'CEP', { maxLength: 9, inputMode: 'numeric' })}
          {input('street', 'Rua', { maxLength: 80 })}
          {input('number', 'Número', { maxLength: 10 })}
          {input('complement', 'Complemento', { maxLength: 80 })}
          {input('neighborhood', 'Bairro', { maxLength: 40 })}
          {input('city', 'Cidade', { maxLength: 40 })}
          {input('state', 'UF', { maxLength: 2 })}
        </div></div>
      <div className="flow-section"><h3>Termos impressos na venda</h3>
        <p className="flow-hint">Até 6 linhas de 75 caracteres (garantia, prazos, montagem...). Saem no rodapé da venda impressa.</p>
        <div className="flow-fields">
          {values.terms.map((line, index) => <FlowField key={index} label={`Termos, linha ${index + 1}`}>
            <input maxLength={75} value={line} disabled={!canWrite}
              onChange={event => set('terms', values.terms.map((item, position) => position === index ? event.target.value : item))} /></FlowField>)}
        </div></div>
    </fieldset>
    {error && <div className="alert alert-error" role="alert">{error}</div>}
    {canWrite && <FlowFooter summary="Aparece no cabeçalho e no rodapé das vendas impressas">
      <button className="primary-button" type="submit" disabled={save.isPending}>{save.isPending ? 'Salvando...' : 'Salvar dados da loja'}</button>
    </FlowFooter>}
  </form>
}

export default function StoreProfilePanel({ userId, store }) {
  const canWrite = store.role === 'OWNER' || store.role === 'MANAGER'
  const profile = useStoreProfile(userId, store.id)
  return <section className="receivables-panel" aria-label={`Dados de ${store.name}`}>
    <div className="catalog-heading"><div><span className="section-eyebrow">DOCUMENTOS</span><h2>Dados da loja</h2>
      <p>Cabeçalho e termos usados na impressão das vendas.{!canWrite && ' Somente proprietário e gerente alteram.'}</p></div>
      <span className="team-icon"><Icon name="store" size={28} /></span></div>
    {profile.isPending ? <p role="status">Carregando dados da loja...</p>
      : profile.isError && !profile.data ? <QueryError query={profile} label="Não foi possível carregar os dados da loja" />
        : <ProfileForm key={profile.data.updatedAt ?? 'novo'} userId={userId} store={store} profile={profile.data} canWrite={canWrite} />}
  </section>
}
