import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelTransfer, createTransfer, getTransfer, getTransfers } from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const transfersKey = (userId, storeId) => ['transfers', userId, storeId]

export function useTransfers(userId, storeId, status, q, page, allowed = true) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...transfersKey(userId, storeId), 'list', { status, q, page, size: 20 }],
    queryFn: ({ signal }) => getTransfers(storeId, { status, q, page, signal }),
    enabled: () => allowed && currentUser(client, userId),
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
}

export function useTransfer(userId, storeId, id) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...transfersKey(userId, storeId), 'detail', id],
    queryFn: ({ signal }) => getTransfer(storeId, id, { signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 0,
  })
}

// Transferir mexe em estoque e custo das duas lojas: o cache da outra loja e invalidado por prefixo.
const refreshAfterChange = (client, userId) => Promise.all(['transfers', 'products', 'stock'].map(
  prefix => client.invalidateQueries({ queryKey: [prefix, userId] })))

export function useCreateTransfer(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['transfer-registration', userId, storeId],
    mutationKey: ['create-transfer', userId, storeId],
    mutationFn: transfer => createTransfer(storeId, transfer),
    onSuccess: () => refreshAfterChange(client, userId),
  })
}

export function useCancelTransfer(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, reason }) => cancelTransfer(storeId, id, { reason }),
    onSuccess: () => refreshAfterChange(client, userId),
  })
}
