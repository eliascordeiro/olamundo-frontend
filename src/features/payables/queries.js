import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelPayable, createPayable, getPayables, payPayable } from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const payablesKey = (userId, storeId) => ['payables', userId, storeId]

export function usePayables(userId, storeId, status, q, page, allowed = true) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...payablesKey(userId, storeId), { status, q, page, size: 20 }],
    queryFn: ({ signal }) => getPayables(storeId, { status, q, page, signal }),
    enabled: () => allowed && currentUser(client, userId),
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
}

export function useCreatePayable(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['payable-registration', userId, storeId],
    mutationKey: ['create-payable', userId, storeId],
    mutationFn: payable => createPayable(storeId, payable),
    onSuccess: () => client.invalidateQueries({ queryKey: payablesKey(userId, storeId) }),
  })
}

export function usePayPayable(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...payoff }) => payPayable(storeId, id, payoff),
    onSuccess: () => client.invalidateQueries({ queryKey: payablesKey(userId, storeId) }),
  })
}

export function useCancelPayable(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...change }) => cancelPayable(storeId, id, change),
    onSuccess: () => client.invalidateQueries({ queryKey: payablesKey(userId, storeId) }),
  })
}
