import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { cameraAvailable, scanBeep, scanSoundEnabled, setScanSound } from './scanFeedback'
import './flow.css'

const CodeScanner = lazy(() => import('./CodeScanner'))

// Blocos compartilhados das telas de lançamento (transferências, entradas, pedidos).

export function FlowField({ label, children }) {
  return <label className="flow-field"><span>{label}</span>{children}</label>
}

export function StatusBadge({ negative, children }) {
  return <span className={`flow-badge${negative ? ' cancelled' : ''}`}>{children}</span>
}

export function FlowToolbar({ children }) {
  return <div className="flow-toolbar">{children}</div>
}

const normalizeCode = text => text.toLowerCase().replace(/[.\s-]/g, '')

/**
 * Busca de produto pensada para o balcao: Enter adiciona o resultado destacado e o foco volta ao campo; setas movem o
 * destaque; codigo exato (leitor de codigo de barras) tem prioridade; Enter antes da resposta do servidor fica na fila.
 */
export function ProductSearch({ value, onChange, results, fetching, onAdd, addLabel, isAdded, inputRef }) {
  const fallback = useRef(null)
  const ref = inputRef ?? fallback
  const [active, setActive] = useState(0)
  const [queued, setQueued] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [flash, setFlash] = useState('')
  const [missing, setMissing] = useState('')
  const [sound, setSound] = useState(scanSoundEnabled)
  const visible = value.trim().length >= 2 ? results ?? [] : null

  function pick(list) {
    return list.find(product => normalizeCode(product.sku) === normalizeCode(value)) ?? list[Math.min(active, list.length - 1)]
  }

  function signal(ok) {
    scanBeep(ok)
    setFlash(ok ? 'ok' : 'error')
    window.setTimeout(() => setFlash(''), 450)
  }

  function add(product) {
    onAdd(product)
    setActive(0)
    setMissing('')
    signal(true)
    ref.current?.focus()
  }

  const scanned = useCallback(code => {
    setScanning(false)
    setQueued(code.trim().length >= 2)
    onChange(code)
    window.setTimeout(() => ref.current?.focus(), 0)
  }, [onChange, ref])

  useEffect(() => { setActive(0) }, [value])
  useEffect(() => {
    if (!queued || !visible) return
    if (visible.length > 0) add(pick(visible))
    else if (!fetching) {
      // Leitor: codigo desconhecido. O texto fica selecionado para a proxima leitura substituir.
      setMissing(value.trim())
      signal(false)
      ref.current?.select()
    }
    if (visible.length > 0 || !fetching) setQueued(false)
  })

  return <div className="flow-search">
    <label className="flow-field"><span>Adicionar produto</span>
      <span className="flow-search-box">
        <input ref={ref} type="search" maxLength={100} value={value} autoComplete="off" data-hotkey-target="product-search"
          data-flash={flash || undefined} enterKeyHint="search"
          placeholder="Digite o nome ou o código (2 letras ou mais) · F2"
          onChange={event => { setQueued(false); setMissing(''); onChange(event.target.value) }}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' && visible?.length) { event.preventDefault(); setActive(index => (index + 1) % visible.length) }
            else if (event.key === 'ArrowUp' && visible?.length) { event.preventDefault(); setActive(index => (index - 1 + visible.length) % visible.length) }
            else if (event.key === 'Enter') {
              event.preventDefault()
              if (visible?.length) add(pick(visible))
              else if (value.trim().length >= 2) setQueued(true)
            }
          }} />
      </span></label>
    <span className="flow-search-tools">
      {cameraAvailable() && <button type="button" className="flow-tool" aria-label="Ler código com a câmera" title="Ler código de barras ou QR code"
        onClick={() => setScanning(true)}>Câmera</button>}
      <button type="button" className="flow-tool" aria-pressed={sound} aria-label="Som da leitura" title="Som ao ler um código"
        onClick={() => { setScanSound(!sound); setSound(!sound) }}>{sound ? 'Som: ligado' : 'Som: desligado'}</button>
    </span>
    {scanning && <Suspense fallback={null}><CodeScanner onDetect={scanned} onClose={() => setScanning(false)} /></Suspense>}
    {missing && <p className="flow-missing" role="alert">Código “{missing}” não encontrado. Confira o produto ou digite parte do nome.</p>}
    {visible && (visible.length > 0
      ? <ul className="flow-results" aria-label="Produtos encontrados">
        {visible.map((product, index) => <li key={product.id} aria-current={index === active ? 'true' : undefined}>
          <div className="flow-info"><strong>{product.name}</strong><span>{product.sku}</span></div>
          <button type="button" className="secondary-button" aria-label={addLabel(product)}
            onClick={() => add(product)}>{isAdded(product) ? 'Já incluído' : 'Adicionar'}</button></li>)}</ul>
      : !fetching && !missing && <p className="flow-empty-hint" role="status">Nenhum produto encontrado.</p>)}
  </div>
}

export function QtyStepper({ name, value, onChange }) {
  const set = next => onChange(String(Math.max(1, next)))
  return <div className="flow-qty">
    <button type="button" aria-label={`Diminuir ${name}`} disabled={Number(value) <= 1} onClick={() => set((Number(value) || 0) - 1)}>−</button>
    <label><span className="flow-sr">Quantidade de {name}</span>
      <input inputMode="numeric" maxLength={10} value={value} onFocus={event => event.target.select()}
        onChange={event => onChange(event.target.value)} /></label>
    <button type="button" aria-label={`Aumentar ${name}`} onClick={() => set((Number(value) || 0) + 1)}>+</button>
  </div>
}

export function RemoveButton({ name, onClick }) {
  return <button type="button" className="flow-remove" aria-label={`Remover ${name}`} title="Remover" onClick={onClick}>✕</button>
}

export function EmptyItems({ children }) {
  return <div className="flow-empty"><strong>Nenhum item ainda</strong><span>{children}</span></div>
}

export function ItemsHeader({ count }) {
  return <div className="flow-items-header"><h3>Itens</h3><span>{count} {count === 1 ? 'produto' : 'produtos'}</span></div>
}

export function FlowFooter({ summary, total, children }) {
  return <div className="flow-footer">
    <div className="flow-total"><span>{summary}</span><strong>{total}</strong></div>
    {children}
  </div>
}
