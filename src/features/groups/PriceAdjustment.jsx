import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { applyPriceAdjustment, previewPriceAdjustment } from '../../api'
import { money } from '../payments/format'

/** Altera Preços do legado: percentual sobre um grupo ou subgrupo, com prévia antes de aplicar. */
export default function PriceAdjustment({ userId, store, groups, onDone }) {
  const client = useQueryClient()
  const [groupId, setGroupId] = useState('')
  const [subgroupId, setSubgroupId] = useState('')
  const [percent, setPercent] = useState('')
  const [allStores, setAllStores] = useState(store.role === 'OWNER')
  // O requestId nasce na prévia: repetir "Aplicar" após falha de rede não reajusta duas vezes.
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState('')
  const request = useMutation({ mutationFn: params => previewPriceAdjustment(store.id, params) })
  const apply = useMutation({ mutationFn: body => applyPriceAdjustment(store.id, body) })
  const subgroups = groups.find(group => group.id === groupId)?.subgroups ?? []

  const reset = setter => value => { setter(value); setPreview(null); setError('') }

  async function review(event) {
    event.preventDefault()
    setError('')
    const value = percent.trim().replace(',', '.')
    if (!groupId || !/^-?\d{1,3}(\.\d{1,2})?$/.test(value) || Number(value) === 0) {
      setError('Escolha o grupo e informe um percentual diferente de zero (negativo reduz).')
      return
    }
    const params = { groupId, ...(subgroupId && { subgroupId }), percent: value, allStores }
    try {
      const result = await request.mutateAsync(params)
      setPreview({ ...result, params: { ...params, requestId: crypto.randomUUID() } })
    } catch (err) { setError(err.message) }
  }

  async function confirm() {
    setError('')
    try {
      const result = await apply.mutateAsync(preview.params)
      await client.invalidateQueries({ queryKey: ['products', userId] })
      onDone(`${result.products} ${result.products === 1 ? 'preço alterado' : 'preços alterados'}.`)
    } catch (err) { setError(err.message) }
  }

  return <form className="customer-form" aria-label="Alterar preços" onSubmit={review}>
    <fieldset disabled={request.isPending || apply.isPending}>
      <div className="customer-fields">
        <label>Grupo<select value={groupId} onChange={event => { reset(setGroupId)(event.target.value); setSubgroupId('') }}>
          <option value="">Escolha o grupo</option>
          {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
        <label>Subgrupo<select value={subgroupId} onChange={event => reset(setSubgroupId)(event.target.value)}>
          <option value="">Todo o grupo</option>
          {subgroups.map(subgroup => <option key={subgroup.id} value={subgroup.id}>{subgroup.name}</option>)}</select></label>
        <label>Percentual (%)<input inputMode="decimal" maxLength={7} value={percent} placeholder="Ex.: 5 ou -10"
          onChange={event => reset(setPercent)(event.target.value)} /></label>
      </div>
      {store.role === 'OWNER' && <label className="team-checkbox">
        <input type="checkbox" checked={allStores} onChange={event => reset(setAllStores)(event.target.checked)} />
        Aplicar em todas as lojas da empresa</label>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      <div className="team-actions"><button type="submit" className="secondary-button">Ver prévia</button></div>
      {preview && <>
        <p role="status"><strong>{preview.products}</strong> {preview.products === 1 ? 'preço será alterado' : 'preços serão alterados'}.</p>
        {preview.samples.length > 0 && <ul className="flow-items" aria-label="Exemplos do reajuste">
          {preview.samples.map(sample => <li key={`${sample.sku}-${sample.storeName}`} className="flow-line">
            <div className="flow-info"><strong>{sample.name}</strong><span>{sample.sku} · {sample.storeName}</span></div>
            <b>{money(sample.oldPrice.toFixed(2))} → {money(sample.newPrice.toFixed(2))}</b></li>)}</ul>}
        {preview.products > 0 && <div className="team-actions">
          <button type="button" className="primary-button" onClick={confirm}>
            {apply.isPending ? 'Aplicando...' : 'Aplicar reajuste'}</button></div>}
      </>}
    </fieldset>
  </form>
}
