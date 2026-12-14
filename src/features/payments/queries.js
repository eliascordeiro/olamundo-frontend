import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createPaymentMethod, getFinancingRates, getOrderPayments, getPaymentMethods, getReceivables, payReceivable, replaceOrderPayments,
  saveFinancingRates, setDefaultPaymentMethod, updatePaymentMethod } from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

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

const methodsKey = (userId, storeId) => ['payment-methods', userId, storeId]
const ratesKey = (userId, storeId, methodId) => ['financing-rates', userId, storeId, methodId]

export function useFinancingRates(userId, storeId, methodId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ratesKey(userId, storeId, methodId),
    queryFn: ({ signal }) => getFinancingRates(storeId, methodId, { signal }),
    enabled: () => Boolean(methodId) && currentUser(client, userId),
    staleTime: 0,
  })
}

export function useSaveFinancingRates(userId, storeId, methodId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: rates => saveFinancingRates(storeId, methodId, rates),
    onSuccess: saved => client.setQueryData(ratesKey(userId, storeId, methodId), saved),
  })
}

export function useCreatePaymentMethod(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['payment-method-registration', userId, storeId],
    mutationKey: ['create-payment-method', userId, storeId],
    mutationFn: method => createPaymentMethod(storeId, method),
    onSuccess: () => client.invalidateQueries({ queryKey: methodsKey(userId, storeId) }),
  })
}

export function useUpdatePaymentMethod(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...method }) => updatePaymentMethod(storeId, id, method),
    onSuccess: () => client.invalidateQueries({ queryKey: methodsKey(userId, storeId) }),
  })
}

export function useSetDefaultPaymentMethod(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, value }) => setDefaultPaymentMethod(storeId, id, value),
    onSuccess: methods => client.setQueryData(methodsKey(userId, storeId), methods),
  })
}
