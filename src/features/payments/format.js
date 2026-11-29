// Valores monetarios chegam como texto decimal; formatacao e soma em centavos (BigInt) sem perder precisao.
export function money(value) {
  const [whole, cents = '00'] = String(value).split('.')
  return `R$ ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${cents.padEnd(2, '0')}`
}

export function toCents(text) {
  const normalized = String(text ?? '').trim().replace(',', '.')
  if (!/^\d{1,10}(?:\.\d{1,2})?$/.test(normalized)) return null
  const [whole, cents = ''] = normalized.split('.')
  return BigInt(whole) * 100n + BigInt(cents.padEnd(2, '0'))
}

// Totais do servidor podem ter ate 24 digitos; a entrada do usuario e limitada por toCents.
export function serverCents(text) {
  const [whole, cents = ''] = String(text).split('.')
  return BigInt(whole) * 100n + BigInt(cents.padEnd(2, '0'))
}

export function fromCents(cents) {
  const negative = cents < 0n
  const value = negative ? -cents : cents
  return `${negative ? '-' : ''}${money(`${value / 100n}.${(value % 100n).toString().padStart(2, '0')}`)}`
}

export const plainDecimal = cents => `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`

export function isoDate(value) {
  const [year, month, day] = String(value).split('-')
  return `${day}/${month}/${year}`
}

export const kindNames = { IMMEDIATE: 'À vista', CARD: 'Cartão', FINANCER: 'Financeira', RECEIVABLE: 'Carnê/cheque próprio' }
