export const cameraAvailable = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)

const soundKey = 'nexo.scan-sound'

export const scanSoundEnabled = () => {
  try { return window.localStorage.getItem(soundKey) !== '0' } catch { return true }
}

export function setScanSound(enabled) {
  try { window.localStorage.setItem(soundKey, enabled ? '1' : '0') } catch { /* sem armazenamento: segue o padrao */ }
}

let context
function tone(frequency, start, length) {
  const Audio = window.AudioContext ?? window.webkitAudioContext
  if (!Audio) return
  context ??= new Audio()
  const oscillator = context.createOscillator()
  const gain = context.createGain()
  oscillator.frequency.value = frequency
  gain.gain.value = 0.08
  oscillator.connect(gain).connect(context.destination)
  oscillator.start(context.currentTime + start)
  oscillator.stop(context.currentTime + start + length)
}

// Um bip curto para leitura ok; dois graves para codigo nao encontrado.
export function scanBeep(ok) {
  if (!scanSoundEnabled()) return
  try {
    if (ok) tone(1400, 0, 0.07)
    else { tone(240, 0, 0.14); tone(240, 0.2, 0.14) }
  } catch { /* audio bloqueado pelo navegador: o aviso visual continua */ }
}
