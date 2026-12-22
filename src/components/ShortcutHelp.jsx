import Modal from './Modal'

const groups = [
  ['Em qualquer tela', [
    [['Ctrl', 'K'], 'Ir para outra tela'],
    [['F2'], 'Buscar produto (abre Vendas se precisar)'],
    [['F4'], 'Consultar estoque em todas as lojas'],
    [['/'], 'Ir para o campo de busca da tela'],
    [['?'], 'Mostrar esta ajuda'],
  ]],
  ['Na venda', [
    [['F2'], 'Buscar produto'],
    [['↑', '↓'], 'Escolher o produto na lista'],
    [['Enter'], 'Adicionar o produto escolhido (código exato tem prioridade)'],
    [['F9'], 'Salvar o rascunho da venda'],
  ]],
  ['Janelas', [[['Esc'], 'Fechar a janela aberta']]],
]

export default function ShortcutHelp({ onClose }) {
  return <Modal title="Atalhos do teclado" onClose={onClose}>
    <div className="shortcut-help">
      {groups.map(([title, items]) => <section key={title} aria-label={title}>
        <h3>{title}</h3>
        <dl>{items.map(([keys, text]) => <div key={text}><dt>{keys.map(key => <kbd key={key}>{key}</kbd>)}</dt><dd>{text}</dd></div>)}</dl>
      </section>)}
      <p className="palette-hint">Leitor de código de barras: leia o código no campo de busca; o produto entra sozinho.</p>
    </div>
  </Modal>
}
