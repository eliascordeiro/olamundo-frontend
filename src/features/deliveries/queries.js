import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addOrderService, ApiError, assignService, completeService, deliverDelivery, getAssemblers, getOrderServices, getDeliveries, getOrderDelivery, scheduleDelivery, updateDelivery } from '../../api'
import { sessionKey } from '../../queries'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const deliveriesKey = (userId, storeId) => ['deliveries', userId, storeId]
const orderDeliveryKey = (userId, storeId, orderId) => ['order-delivery', userId, storeId, orderId]

export function useAssemblers(userId, storeId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['assemblers', userId, storeId],
    queryFn: ({ signal }) => getAssemblers(storeId, { signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
  })
}

// 404 significa apenas que a venda ainda nao tem entrega agendada.
export function useOrderDelivery(userId, storeId, orderId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: orderDeliveryKey(userId, storeId, orderId),
    queryFn: async ({ signal }) => {
      try { return await getOrderDelivery(storeId, orderId, { signal }) }
      catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error }
    },
    enabled: () => Boolean(orderId) && currentUser(client, userId),
    staleTime: 0,
  })
}

export function useDeliveries(userId, storeId, status, page) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...deliveriesKey(userId, storeId), { status, page, size: 20 }],
    queryFn: ({ signal }) => getDeliveries(storeId, { status, page, signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
  })
}

export function useDeliveryAction(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ action, orderId, version, body }) => {
      if (action === 'schedule') return scheduleDelivery(storeId, orderId, body)
      if (action === 'update') return updateDelivery(storeId, orderId, { ...body, version })
      return deliverDelivery(storeId, orderId, version)
    },
    onSuccess: (delivery) => {
      client.setQueryData(orderDeliveryKey(userId, storeId, delivery.orderId), delivery)
      return client.invalidateQueries({ queryKey: deliveriesKey(userId, storeId) })
    },
  })
}

const orderServicesKey = (userId, storeId, orderId) => ['order-services', userId, storeId, orderId]

export function useOrderServices(userId, storeId, orderId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: orderServicesKey(userId, storeId, orderId),
    queryFn: ({ signal }) => getOrderServices(storeId, orderId, { signal }),
    enabled: () => Boolean(orderId) && currentUser(client, userId),
    staleTime: 0,
  })
}

// O status da entrega e derivado dos servicos, entao tudo e recarregado junto.
export function useOrderServiceAction(userId, storeId, orderId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ action, id, ...body }) => {
      if (action === 'add') return addOrderService(storeId, orderId, body)
      if (action === 'assign') return assignService(storeId, id, body)
      return completeService(storeId, id, body.version)
    },
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: orderServicesKey(userId, storeId, orderId) }),
      client.invalidateQueries({ queryKey: orderDeliveryKey(userId, storeId, orderId) }),
      client.invalidateQueries({ queryKey: deliveriesKey(userId, storeId) }),
      client.invalidateQueries({ queryKey: ['services', userId, storeId] }),
      client.invalidateQueries({ queryKey: ['services-report', userId, storeId] }),
    ]),
  })
}
