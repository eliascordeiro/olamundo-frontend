import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getOrderPayments, getPaymentMethods, getReceivables, payReceivable, replaceOrderPayments } from '../../api'
import { sessionKey } from '../../queries'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const receivablesKey = (userId, storeId) => ['receivables', userId, storeId]
const orderPaymentsKey = (userId, storeId, orderId) => ['order-payments', userId, storeId, orderId]

export function usePaymentMethods(userId, storeId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['payment-methods', userId, storeId],
    queryFn: ({ signal }) => getPaymentMethods(storeId, { signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
  })
}

export function useOrderPayments(userId, storeId, orderId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: orderPaymentsKey(userId, storeId, orderId),
    queryFn: ({ signal }) => getOrderPayments(storeId, orderId, { signal }),
    enabled: () => Boolean(orderId) && currentUser(client, userId),
    staleTime: 0,
  })
}

export function useReplacePayments(userId, storeId, orderId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (payments) => replaceOrderPayments(storeId, orderId, payments),
    onSuccess: (saved) => client.setQueryData(orderPaymentsKey(userId, storeId, orderId), saved),
  })
}

export function useReceivables(userId, storeId, status, page) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...receivablesKey(userId, storeId), { status, page, size: 20 }],
    queryFn: ({ signal }) => getReceivables(storeId, { status, page, signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
  })
}

export function usePayReceivable(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...payoff }) => payReceivable(storeId, id, payoff),
    onSuccess: () => client.invalidateQueries({ queryKey: receivablesKey(userId, storeId) }),
  })
}
