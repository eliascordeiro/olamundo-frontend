import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getCommissionRates, getReport, getTableReport, setCommissionRate } from '../../api'
import { sessionKey } from '../../queries'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const ratesKey = (userId, storeId) => ['commission-rates', userId, storeId]

export function useReport(userId, storeId, kind, from, to, enabled, salespersonId = '') {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['report', userId, storeId, kind, from, to, salespersonId],
    queryFn: ({ signal }) => getReport(storeId, kind, from, to, { salespersonId, signal }),
    enabled: () => enabled && Boolean(from) && Boolean(to) && currentUser(client, userId),
    staleTime: 0,
  })
}

export function useTableReport(userId, storeId, kind, params, enabled) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['table-report', userId, storeId, kind, params],
    queryFn: ({ signal }) => getTableReport(storeId, kind, params, { signal }),
    enabled: () => enabled && currentUser(client, userId),
    staleTime: 0,
  })
}

export function useCommissionRates(userId, storeId, enabled) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ratesKey(userId, storeId),
    queryFn: ({ signal }) => getCommissionRates(storeId, { signal }),
    enabled: () => enabled && currentUser(client, userId),
    staleTime: 0,
  })
}

export function useSetCommissionRate(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ groupId, commission }) => setCommissionRate(storeId, groupId, commission),
    onSuccess: (rates) => client.setQueryData(ratesKey(userId, storeId), rates),
  })
}
