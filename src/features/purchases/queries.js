import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelGoodsReceipt, createGoodsReceipt, getGoodsReceipt, getGoodsReceipts } from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const receiptsKey = (userId, storeId) => ['goods-receipts', userId, storeId]

export function useGoodsReceipts(userId, storeId, status, q, page, allowed = true) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...receiptsKey(userId, storeId), 'list', { status, q, page, size: 20 }],
    queryFn: ({ signal }) => getGoodsReceipts(storeId, { status, q, page, signal }),
    enabled: () => allowed && currentUser(client, userId),
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
}

export function useGoodsReceipt(userId, storeId, id) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...receiptsKey(userId, storeId), 'detail', id],
    queryFn: ({ signal }) => getGoodsReceipt(storeId, id, { signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
  })
}

// Entrada mexe em estoque, custo e contas a pagar: invalida tambem esses caches.
const refreshAfterChange = (client, userId, storeId) => Promise.all([
  client.invalidateQueries({ queryKey: receiptsKey(userId, storeId) }),
  client.invalidateQueries({ queryKey: ['payables', userId, storeId] }),
  client.invalidateQueries({ queryKey: ['products', userId, storeId] }),
  client.invalidateQueries({ queryKey: ['stock', userId, storeId] }),
])

export function useCreateGoodsReceipt(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['goods-receipt-registration', userId, storeId],
    mutationKey: ['create-goods-receipt', userId, storeId],
    mutationFn: receipt => createGoodsReceipt(storeId, receipt),
    onSuccess: () => refreshAfterChange(client, userId, storeId),
  })
}

export function useCancelGoodsReceipt(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }) => cancelGoodsReceipt(storeId, id, { reason }),
    onSuccess: () => refreshAfterChange(client, userId, storeId),
  })
}
