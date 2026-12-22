import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useStoreProfile } from '../features/storeprofile/queries'
import './print-document.css'

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/**
 * Documento A4 que so aparece na impressao. Abre a caixa de impressao ao montar e avisa `onDone` quando ela fecha,
 * para que um Ctrl+P posterior volte a imprimir a tela.
 */
export default function PrintDocument({ userId, store, title, onDone, children }) {
  const profile = useStoreProfile(userId, store.id)
  const ready = !profile.isPending

  useEffect(() => {
    if (!ready) return undefined
    window.addEventListener('afterprint', onDone, { once: true })
    const timer = setTimeout(() => window.print(), 0)
    return () => { clearTimeout(timer); window.removeEventListener('afterprint', onDone) }
  }, [ready, onDone])

  const data = profile.data
  const header = [data?.cnpj && `CNPJ ${data.cnpj}`, data?.phone && `Fone ${data.phone}`].filter(Boolean).join(' · ')
  return createPortal(<div className="print-doc-root">
    <header className="print-doc-header">
      <div><h1>{data?.legalName || store.name}</h1>{header && <p>{header}</p>}</div>
      <div><strong>{title}</strong><p>{dateTime.format(new Date())}</p></div>
    </header>
    {children}
  </div>, document.body)
}

export function Signatures({ labels }) {
  return <div className="print-signatures">{labels.map(label => <div key={label}><span />{label}</div>)}</div>
}
