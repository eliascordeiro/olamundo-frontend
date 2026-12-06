import Icon from '../../components/Icon'

const operations = [
  { id: 'catalog', icon: 'products', title: 'Produtos e preços', description: 'Encontre o item do atendimento e confira seu preço de catálogo.', action: 'Abrir catálogo' },
  { id: 'inventory', icon: 'inventory', title: 'Estoque da loja', description: 'Consulte a disponibilidade e acompanhe entradas e saídas por produto.', action: 'Consultar estoque' },
  { id: 'orders', icon: 'orders', title: 'Vendas', description: 'Monte a venda, registre pagamentos e entrega e confirme a baixa de estoque.', action: 'Abrir vendas' },
]

export function RetailOverview({ store, draftCount, onSectionChange }) {
  return <section className="store-overview" aria-label={`Visão geral de ${store.name}`}>
    <div className="catalog-heading">
      <div><span className="section-eyebrow">ROTINA ORGANIZADA</span><h2>Visão geral</h2>
        <p>Seu ponto de partida para a operação de {store.name}.</p></div>
      <span className="feature-badge">Disponível agora</span>
    </div>
    <div className="retail-hero">
      <div><span className="section-eyebrow">DO PRODUTO AO ATENDIMENTO</span>
        <h3>A loja no centro.<br />O cliente no horizonte.</h3>
        <p>Comece pelo produto, confira o estoque e monte a venda com cliente, vendedor e pagamentos.</p>
        <button type="button" className="primary-button" onClick={() => onSectionChange('catalog')}>
          Consultar produtos <Icon name="arrow" size={17} />
        </button>
      </div>
      <div className="retail-hero-art" aria-hidden="true"><Icon name="sofa" size={108} /><span>MÓVEIS & ELETRO</span><div><Icon name="products" size={16} /> Cada item, no seu lugar.</div></div>
    </div>
    {draftCount > 0 && <div className="draft-reminder">
      <Icon name="orders" /><p><strong>Há {draftCount} {draftCount === 1 ? 'produto' : 'produtos'} na nova venda.</strong>
        <span>Seleção em memória, ainda não salva no servidor.</span></p>
      <button type="button" className="inline-button" onClick={() => onSectionChange('orders')}>Continuar venda <Icon name="arrow" size={16} /></button>
    </div>}
    <div className="overview-grid">
      {operations.map(item => <article className="overview-card" key={item.id}>
        <span className="operation-icon"><Icon name={item.icon} size={23} /></span>
        <h3>{item.title}</h3><p>{item.description}</p>
        <button type="button" className="inline-button" onClick={() => onSectionChange(item.id)}>{item.action} <Icon name="arrow" size={16} /></button>
      </article>)}
    </div>
  </section>
}
