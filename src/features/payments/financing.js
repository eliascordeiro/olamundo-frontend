import { fromCents, serverCents } from './format'

const FACTOR_UNITS = 100000n

// Fator chega do servidor como texto com ate 5 casas; vira inteiro escalonado para nao perder precisao.
export function factorUnits(text) {
  const normalized = String(text ?? '').trim().replace(',', '.')
  if (!/^\d{1,2}(?:\.\d{1,5})?$/.test(normalized)) return null
  const [whole, fraction = ''] = normalized.split('.')
  return BigInt(whole) * FACTOR_UNITS + BigInt(fraction.padEnd(5, '0'))
}

/** Espelha o servidor: parcela = arredonda_meio_para_cima((valor + TAC) x fator) + acrescimo; total = parcela x parcelas. */
export function installmentPlan(rate, baseCents) {
  const units = factorUnits(rate.factor)
  if (units === null || units <= 0n) return null
  const product = (baseCents + serverCents(rate.tac)) * units
  let installment = product / FACTOR_UNITS
  if ((product % FACTOR_UNITS) * 2n >= FACTOR_UNITS) installment += 1n
  installment += serverCents(rate.surcharge)
  const installments = BigInt(rate.installments)
  const total = installment * installments
  return { installments: Number(installments), installmentCents: installment, totalCents: total, interestCents: total - baseCents }
}

export const describePlan = plan => `${plan.installments}x ${fromCents(plan.installmentCents)} = ${fromCents(plan.totalCents)} (juros ${fromCents(plan.interestCents)})`
