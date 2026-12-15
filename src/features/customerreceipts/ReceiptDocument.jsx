import { createPortal } from 'react-dom'
import { isoDate, money, serverCents } from '../payments/format'
import { useStoreProfile } from '../storeprofile/queries'
import { amountInWords } from './text'
import './receipt-print.css'

export const deliveryNames = { NORMAL: 'Entrega normal', ENCOMENDA: 'Encomenda' }
export const paymentNames = { CREDITO: 'Cartão de crédito', DEBITO: 'Cartão de débito', DINHEIRO: 'Dinheiro', CARNE: 'Carnê', OUTROS: 'Outros' }
const longDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' })
const join = (parts, separator = ' · ') => parts.filter(Boolean).join(separator)
const cep = zip => zip && zip.length === 8 ? `${zip.slice(0, 5)}-${zip.slice(5)}` : zip
const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1)

/** Uma via do recibo. `label` identifica a via ("Via do cliente") e `ariaLabel` o nome acessivel do documento. */
export function ReceiptDocument({ receipt, store, profile, label, ariaLabel }) {
  const number = String(receipt.number).padStart(6, '0')
  const cents = serverCents(receipt.amount)
  const issued = new Date(`${receipt.issueDate}T12:00:00`)
  const address = join([join([profile?.street, profile?.number], ', '), profile?.neighborhood, join([profile?.city, profile?.state], '/'),
    cep(profile?.zip) && `CEP ${cep(profile.zip)}`])
  const header = join([profile?.legalName && profile.legalName !== store.name ? profile.legalName : null,
    profile?.cnpj && `CNPJ ${profile.cnpj}`, profile?.stateRegistration && `I.E. ${profile.stateRegistration}`])
  const contacts = join([profile?.phone && `Fone ${profile.phone}`, profile?.whatsapp && `WhatsApp ${profile.whatsapp}`, profile?.email])
  const hasReference = receipt.descriptionLines.length > 0 || receipt.items.length > 0

  return <article className={`rc-doc status-${receipt.status.toLowerCase()}`} aria-label={ariaLabel ?? `Recibo ${receipt.number}`}>
    {receipt.status === 'CANCELLED' && <div className="rc-watermark" aria-hidden="true">CANCELADO</div>}
    <header className="rc-header">
      <div className="rc-brand">
        <h1>{store.name}</h1>
        {header && <p>{header}</p>}
        {address && <p>{address}</p>}
        {contacts && <p>{contacts}</p>}
      </div>
      <div className="rc-ticket">
        <span>RECIBO</span>
        <strong>Nº {number}</strong>
        <small>{isoDate(receipt.issueDate)}</small>
        {label && <em>{label}</em>}
      </div>
    </header>

    <section className="rc-amount">
      <span>Valor recebido</span>
      <strong>{money(receipt.amount)}</strong>
      <em>({amountInWords(cents)})</em>
    </section>

    <p className="rc-statement">
      Recebemos de <b>{receipt.customerName}</b>{receipt.customerDocument && <>, CPF/CNPJ {receipt.customerDocument}</>}, a quantia de{' '}
      <b>{money(receipt.amount)}</b>, {hasReference ? 'referente a:' : 'referente à compra de mercadorias.'}
    </p>

    {receipt.items.length > 0 && <table className="rc-table">
      <thead><tr><th>Código</th><th>Produto</th><th className="num">Qtde</th></tr></thead>
      <tbody>{receipt.items.map(item => <tr key={item.line}><td className="code">{item.productCode ?? '—'}</td><td>{item.description}</td>
        <td className="num">{item.quantity}</td></tr>)}</tbody>
    </table>}

    {receipt.descriptionLines.length > 0 && <div className="rc-notes">
      <h3>Observações</h3>
      {receipt.descriptionLines.map((line, index) => <p key={index}>{line}</p>)}
    </div>}

    <div className="rc-chips">
      <span><small>Forma de pagamento</small>{paymentNames[receipt.paymentMethod]}</span>
      <span><small>Entrega</small>{deliveryNames[receipt.deliveryType]}</span>
    </div>

    <p className="rc-place">{capitalize(join([profile?.city, longDate.format(issued)], ', '))}.</p>
    <div className="rc-signatures">
      <div><span />Assinatura do cliente</div>
      <div><span />{store.name}</div>
    </div>
  </article>
}

/** Documento para impressao: oculto na tela; `copies` = 1 (via do cliente) ou 2 (cliente e loja na mesma folha). */
export function ReceiptPrint({ userId, store, receipt, copies }) {
  const profile = useStoreProfile(userId, store.id).data
  const labels = copies === 2 ? ['Via do cliente', 'Via da loja'] : [null]
  return createPortal(<div className={`rc-print-root${copies === 2 ? ' two' : ''}${receipt.items.length > 6 ? ' long' : ''}`}>
    {labels.map((label, index) => <div className="rc-copy" key={index}>
      <ReceiptDocument receipt={receipt} store={store} profile={profile} label={label}
        ariaLabel={`Impressão do recibo ${receipt.number}${label ? ` — ${label.toLowerCase()}` : ''}`} />
      {index < labels.length - 1 && <div className="rc-cut" aria-hidden="true"><span>✂ recorte aqui</span></div>}
    </div>)}
  </div>, document.body)
}
