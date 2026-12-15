import Icon from '../../components/Icon'
import OverviewDashboard from './OverviewDashboard'

const operations = [
  { id: 'catalog', icon: 'products', title: 'Produtos e preços', description: 'Encontre o item do atendimento e confira seu preço de catálogo.', action: 'Abrir catálogo' },
  { id: 'inventory', icon: 'inventory', title: 'Estoque da loja', description: 'Consulte a disponibilidade e acompanhe entradas e saídas por produto.', action: 'Consultar estoque' },
  { id: 'orders', icon: 'orders', title: 'Vendas', description: 'Monte a venda, registre pagamentos e entrega e confirme a baixa de estoque.', action: 'Abrir vendas' },
]

export function RetailOverview({ userId, store, draftCount, onSectionChange, onOpenOrder }) {
  return <section className="store-overview" aria-label={`Visão geral de ${store.name}`}>
    <div className="catalog-heading">
      <div><h2>Visão geral</h2></div>
    </div>
    {draftCount > 0 && <div className="draft-reminder">
      <Icon name="orders" /><p><strong>Há {draftCount} {draftCount === 1 ? 'produto' : 'produtos'} na nova venda.</strong>
        <span>Seleção em memória, ainda não salva no servidor.</span></p>
      <button type="button" className="inline-button" onClick={() => onSectionChange('orders')}>Continuar venda <Icon name="arrow" size={16} /></button>
    </div>}
    <OverviewDashboard userId={userId} store={store} onSectionChange={onSectionChange} onOpenOrder={onOpenOrder} />
    <h3 className="overview-subtitle">Atalhos</h3>
    <div className="overview-grid">
      {operations.map(item => <article className="overview-card" key={item.id}>
        <span className="operation-icon"><Icon name={item.icon} size={23} /></span>
        <h3>{item.title}</h3><p>{item.description}</p>
        <button type="button" className="inline-button" onClick={() => onSectionChange(item.id)}>{item.action} <Icon name="arrow" size={16} /></button>
      </article>)}
    </div>
  </section>
}
