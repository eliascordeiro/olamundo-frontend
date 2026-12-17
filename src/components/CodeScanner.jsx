import { useEffect, useRef, useState } from 'react'
import Modal from './Modal'

const formats = ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf', 'codabar', 'qr_code']

// Le codigo de barras ou QR code pela camera: usa o BarcodeDetector do navegador e, se nao houver, a biblioteca ZXing.
export default function CodeScanner({ onDetect, onClose }) {
  const video = useRef(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let stopped = false
    let stream
    let controls
    let timer

    function found(value) {
      if (stopped || !value) return
      stopped = true
      onDetect(String(value).trim())
    }

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false })
        if (stopped) return
        video.current.srcObject = stream
        video.current.play().catch(() => {})
        if ('BarcodeDetector' in window) {
          const detector = new window.BarcodeDetector({ formats })
          const tick = async () => {
            if (stopped) return
            try { found((await detector.detect(video.current))[0]?.rawValue) } catch { /* quadro sem codigo */ }
            if (!stopped) timer = window.setTimeout(tick, 150)
          }
          tick()
        } else {
          const { BrowserMultiFormatReader } = await import('@zxing/browser')
          if (stopped) return
          controls = await new BrowserMultiFormatReader().decodeFromStream(stream, video.current, result => found(result?.getText()))
        }
      } catch (err) {
        setError(err?.name === 'NotAllowedError'
          ? 'Permita o uso da câmera no navegador para ler códigos.'
          : 'Não foi possível abrir a câmera neste aparelho.')
      }
    }
    start()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      controls?.stop()
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [onDetect])

  return <Modal title="Ler código" onClose={onClose}>
    {error ? <div className="alert alert-error" role="alert">{error}</div> : <>
      <div className="scanner-frame"><video ref={video} muted playsInline aria-label="Imagem da câmera" /><span className="scanner-line" aria-hidden="true" /></div>
      <p className="catalog-hint" role="status">Aponte para o código de barras ou QR code do produto.</p>
    </>}
  </Modal>
}
