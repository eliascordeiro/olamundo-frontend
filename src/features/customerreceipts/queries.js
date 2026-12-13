import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelCustomerReceipt, createCustomerReceipt, getCustomerReceipt, getCustomerReceipts } from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const receiptsKey = (userId, storeId) => ['customer-receipts', userId, storeId]

export function useCustomerReceipts(userId, storeId, status, q, page) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...receiptsKey(userId, storeId), 'list', { status, q, page, size: 20 }],
    queryFn: ({ signal }) => getCustomerReceipts(storeId, { status, q, page, signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
}

export function useCustomerReceipt(userId, storeId, id) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...receiptsKey(userId, storeId), 'detail', id],
    queryFn: ({ signal }) => getCustomerReceipt(storeId, id, { signal }),
    enabled: () => Boolean(id) && currentUser(client, userId),
    staleTime: 0,
    refetchOnWindowFocus: false,
  })
}

export function useCreateCustomerReceipt(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['customer-receipt-registration', userId, storeId],
    mutationKey: ['create-customer-receipt', userId, storeId],
    mutationFn: receipt => createCustomerReceipt(storeId, receipt),
    onSuccess: () => client.invalidateQueries({ queryKey: receiptsKey(userId, storeId) }),
  })
}

export function useCancelCustomerReceipt(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...change }) => cancelCustomerReceipt(storeId, id, change),
    onSuccess: () => client.invalidateQueries({ queryKey: receiptsKey(userId, storeId) }),
  })
}
