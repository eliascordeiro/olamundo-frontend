// Mesma regra do servidor: pauta e automatica e e o teto da linha; o flexivel e somado entre as linhas sem pauta.
export function lineLimit(rule, grossCents) {
  if (!rule) return null
  const pauta = Number(rule.pautaPercent) > 0
  const basisPoints = BigInt(Math.round(Number(pauta ? rule.pautaPercent : rule.flexiblePercent) * 100))
  return { pauta, cents: (grossCents * basisPoints + 5000n) / 10000n }
}

export function discountExcess(lines) {
  let pautaExcess = 0n
  let flexible = 0n
  for (const { limit, discountCents } of lines) {
    if (!limit) continue
    if (!limit.pauta) flexible += discountCents - limit.cents
    else if (discountCents > limit.cents) pautaExcess += discountCents - limit.cents
  }
  return pautaExcess + (flexible > 0n ? flexible : 0n)
}
