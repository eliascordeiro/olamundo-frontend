import { createPortal } from 'react-dom'
import { useCustomer } from '../customers/queries'
import { useOrderDelivery } from '../deliveries/queries'
import { fromCents, isoDate, money, serverCents } from '../payments/format'
import { useOrderPayments } from '../payments/queries'
import { useStoreProfile } from '../storeprofile/queries'
import './sale-print.css'

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const longDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' })
const kindNames = { IMMEDIATE: 'À vista', CARD: 'Cartão', FINANCER: 'Financeira', RECEIVABLE: 'Crediário' }
const statusLabel = { DRAFT: 'Rascunho · aguardando confirmação', CONFIRMED: 'Venda confirmada', CANCELLED: 'Venda cancelada' }

const join = (parts, separator = ' · ') => parts.filter(Boolean).join(separator)
const cep = zip => zip && zip.length === 8 ? `${zip.slice(0, 5)}-${zip.slice(5)}` : zip
const percent = (part, whole) => whole > 0n ? `(${String(Number(part * 1000n / whole) / 10).replace('.', ',')}%)` : ''


function Field({ label, children }) {
  if (!children) return null
  return <div className="sp-field"><span>{label}</span><strong>{children}</strong></div>
}

function Address({ street, number, complement, neighborhood, city, state, zip }) {
  const line = join([join([street, number], ', '), complement, neighborhood], ' · ')
  const place = join([join([city, state], '/'), cep(zip) && `CEP ${cep(zip)}`], ' · ')
  return line || place ? <>{line}{line && place && <br />}{place}</> : null
}

function CustomerBlock({ userId, store, summary, delivery }) {
  const customer = useCustomer(userId, store.id, summary.customerId)
  const data = customer.data
  const target = delivery?.street ? delivery : data
  return <section className="sp-card">
    <h3>Cliente</h3>
    <div className="sp-grid">
      <Field label="Nome / razão social">{summary.customerName ?? 'Consumidor final'}</Field>
      <Field label="CPF / CNPJ">{data?.document}</Field>
      <Field label="Telefone">{join([data?.phone, data?.mobile])}</Field>
    </div>
    {target && <div className="sp-field wide"><span>{delivery?.street ? 'Endereço de entrega' : 'Endereço'}</span>
      <strong><Address street={target.street} number={target.number} complement={target.complement}
        neighborhood={target.neighborhood} city={target.city} state={target.state} zip={target.zip} /></strong></div>}
  </section>
}

function Document({ userId, store, order }) {
  const { summary, items } = order
  const profile = useStoreProfile(userId, store.id).data
  const payments = useOrderPayments(userId, store.id, summary.id).data ?? []
  const delivery = useOrderDelivery(userId, store.id, summary.id).data
  const freight = serverCents(summary.freight ?? '0')
  const discount = serverCents(summary.discount ?? '0')
  const gross = serverCents(summary.total) - freight + discount
  const header = join([profile?.legalName && profile.legalName !== store.name ? profile.legalName : null,
    profile?.cnpj && `CNPJ ${profile.cnpj}`, profile?.stateRegistration && `I.E. ${profile.stateRegistration}`])
  const contacts = join([profile?.phone && `Fone ${profile.phone}`, profile?.whatsapp && `WhatsApp ${profile.whatsapp}`, profile?.email])
  const number = String(summary.number).padStart(6, '0')
  const fulfilment = delivery ? { label: 'Entrega', detail: delivery.scheduledDate ? `agendada para ${isoDate(delivery.scheduledDate)}` : 'a agendar' }
    : summary.status === 'DRAFT' ? { label: 'Entrega ou retirada', detail: 'a definir' } : { label: 'Retirada na loja', detail: '' }

  return <article className={`sale-doc status-${summary.status.toLowerCase()}`} aria-label={`Impressão da venda ${summary.number}`}>
    {summary.status === 'CANCELLED' && <div className="sp-watermark" aria-hidden="true">CANCELADA</div>}
    <header className="sp-header">
      <div className="sp-brand">
        <h1>{store.name}</h1>
        {header && <p>{header}</p>}
        <p><Address street={profile?.street} number={profile?.number} complement={profile?.complement}
          neighborhood={profile?.neighborhood} city={profile?.city} state={profile?.state} zip={profile?.zip} /></p>
        {contacts && <p>{contacts}</p>}
      </div>
      <div className="sp-ticket">
        <span>VENDA</span>
        <strong>Nº {number}</strong>
        <small>{dateTime.format(new Date(summary.createdAt))}</small>
        <em>{statusLabel[summary.status]}</em>
      </div>
    </header>

    <CustomerBlock userId={userId} store={store} summary={summary} delivery={delivery} />

    <section className="sp-card">
      <h3>Produtos</h3>
      <table className="sp-table">
        <thead><tr><th>Código</th><th>Produto</th><th className="num">Qtde</th><th className="num">Valor</th>
          <th className="num">Desc.</th><th className="num">Total</th><th>Saída</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.productId}>
          <td className="code">{item.sku}</td>
          <td>{item.productName}</td>
          <td className="num">{item.quantity}</td>
          <td className="num">{money(item.unitPrice)}</td>
          <td className="num">{Number(item.discount) > 0 ? money(item.discount) : '—'}</td>
          <td className="num strong">{money(item.lineTotal)}</td>
          <td>{item.exitStoreName ?? store.name}</td>
        </tr>)}</tbody>
      </table>
    </section>

    <div className="sp-split">
      <section className="sp-card">
        <h3>Pagamento</h3>
        {payments.length === 0 ? <p className="sp-muted">Forma de pagamento ainda não registrada.</p>
          : <ul className="sp-payments">{payments.map(payment => <li key={payment.id}>
            <strong>{payment.methodName ?? kindNames[payment.kind]}</strong>
            <span>{payment.installments > 1 ? `${payment.installments}x de ${money(payment.installmentAmount ?? payment.amount)}` : 'À vista'}
              {payment.firstDueDate && ` · 1º vencimento ${isoDate(payment.firstDueDate)}`}</span>
            <b>{money(payment.customerTotal ?? payment.amount)}</b>
          </li>)}</ul>}
        <div className="sp-fulfilment"><strong>{fulfilment.label}</strong>{fulfilment.detail && <span>{fulfilment.detail}</span>}</div>
        {delivery?.notes && <p className="sp-muted">Obs.: {delivery.notes}</p>}
      </section>
      <section className="sp-card sp-totals">
        <h3>Resumo</h3>
        <dl>
          <div><dt>Total dos produtos</dt><dd>{fromCents(gross)}</dd></div>
          {freight > 0n && <div><dt>Serviço / frete</dt><dd>{fromCents(freight)}</dd></div>}
          {discount > 0n && <div><dt>Desconto {percent(discount, gross)}</dt><dd>− {fromCents(discount)}</dd></div>}
          <div className="grand"><dt>Total da compra</dt><dd>{money(summary.total)}</dd></div>
        </dl>
      </section>
    </div>

    <section className="sp-card sp-meta">
      <Field label="Local da venda">{store.name}</Field>
      <Field label="Data da venda">{longDate.format(new Date(summary.createdAt))}</Field>
      <Field label="Vendedor">{summary.salespersonName}</Field>
    </section>

    {profile?.terms?.length > 0 && <section className="sp-terms">
      <h3>Termos e condições</h3>
      {profile.terms.map((line, index) => <p key={index}>{line}</p>)}
    </section>}

    <div className="sp-signatures">
      <div><span /> Cliente</div>
      <div><span /> {store.name}</div>
    </div>
    <footer className="sp-footer">Documento emitido em {dateTime.format(new Date())} · Venda nº {number} · {store.name}</footer>
  </article>
}

export default function SalePrint({ userId, store, order }) {
  return createPortal(<div className="sale-print-root"><Document userId={userId} store={store} order={order} /></div>, document.body)
}
