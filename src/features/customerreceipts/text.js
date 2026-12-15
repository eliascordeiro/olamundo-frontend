const MAX_LINES = 4
const LINE_WIDTH = 70

/** Quebra o texto em linhas de ate `width` caracteres, sem partir palavras (o recibo imprime ate 4 linhas de 70). */
export function wrapText(text, width = LINE_WIDTH) {
  const lines = []
  for (const paragraph of text.split('\n')) {
    let current = ''
    for (let word of paragraph.trim().split(/\s+/).filter(Boolean)) {
      while (word.length > width) {
        if (current) { lines.push(current); current = '' }
        lines.push(word.slice(0, width))
        word = word.slice(width)
      }
      if (!current) current = word
      else if (current.length + 1 + word.length <= width) current += ` ${word}`
      else { lines.push(current); current = word }
    }
    if (current) lines.push(current)
  }
  return lines
}

export { LINE_WIDTH, MAX_LINES }

const units = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze',
  'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove']
const tens = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const hundreds = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos']

function belowThousand(n) {
  if (n === 100) return 'cem'
  const parts = []
  const rest = n % 100
  if (n >= 100) parts.push(hundreds[Math.floor(n / 100)])
  if (rest > 0) parts.push(rest < 20 ? units[rest] : `${tens[Math.floor(rest / 10)]}${rest % 10 ? ` e ${units[rest % 10]}` : ''}`)
  return parts.join(' e ')
}

function integerWords(n) {
  if (n === 0) return 'zero'
  const scales = [[1e9, 'bilhão', 'bilhões'], [1e6, 'milhão', 'milhões'], [1e3, 'mil', 'mil']]
  const parts = []
  let rest = n
  for (const [size, singular, plural] of scales) {
    const group = Math.floor(rest / size)
    if (!group) continue
    parts.push(size === 1e3 ? (group === 1 ? 'mil' : `${belowThousand(group)} mil`) : `${belowThousand(group)} ${group === 1 ? singular : plural}`)
    rest %= size
  }
  if (rest) parts.push(belowThousand(rest))
  const last = parts.length > 1 ? rest || Math.floor(n % 1000) : 0
  if (parts.length > 1 && last > 0 && (last < 100 || last % 100 === 0)) return `${parts.slice(0, -1).join(' ')} e ${parts.at(-1)}`
  return parts.join(' ')
}

/** Valor por extenso em reais, a partir de centavos inteiros: 50000n -> "quinhentos reais". */
export function amountInWords(cents) {
  const total = Number(cents)
  const reais = Math.floor(total / 100)
  const centavos = total % 100
  const money = reais === 0 ? '' : `${integerWords(reais)} ${reais === 1 ? 'real' : reais % 1e6 === 0 ? 'de reais' : 'reais'}`
  const change = centavos === 0 ? '' : `${integerWords(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`
  return [money, change].filter(Boolean).join(' e ') || 'zero real'
}

// Frases mais usadas nos recibos do sistema antigo, agrupadas para inserir com um clique.
export const phraseGroups = [
  ['Pagamento', ['Pagamento via PIX', 'Pagamento no débito', 'Parcelado em 10x sem juros', 'Parcelado em 12x']],
  ['Entrega', ['Entrega hoje', 'Entrega amanhã', 'Cliente retira na loja', 'Ligar antes de entregar']],
  ['Montagem', ['Montagem de 4 a 7 dias úteis após a entrega', 'Montagem em até 5 dias úteis após a entrega']],
]
