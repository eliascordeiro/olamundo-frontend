export const deliveryStatusNames = { SCHEDULED: 'Agendada', DELIVERED: 'Entregue', CANCELLED: 'Cancelada' }
export const assemblyStatusNames = { NONE: 'Sem montagem', PENDING: 'Montagem pendente', DONE: 'Montagem concluída' }

export function addressLine(delivery) {
  if (!delivery.street) return 'Retirada na loja / sem endereço'
  const parts = [`${delivery.street}${delivery.number ? `, ${delivery.number}` : ''}`, delivery.complement,
    delivery.neighborhood, delivery.city && `${delivery.city}${delivery.state ? `/${delivery.state}` : ''}`]
  return parts.filter(Boolean).join(' · ')
}
