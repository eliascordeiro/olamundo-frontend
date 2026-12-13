import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { getStoreProfile, saveStoreProfile } from '../../api'
import { sessionKey } from '../../queries'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const profileKey = (userId, storeId) => ['store-profile', userId, storeId]

export function useStoreProfile(userId, storeId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: profileKey(userId, storeId),
    queryFn: ({ signal }) => getStoreProfile(storeId, { signal }),
    enabled: () => currentUser(client, userId),
    staleTime: 60_000,
  })
}

export function useSaveStoreProfile(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: profile => saveStoreProfile(storeId, profile),
    onSuccess: saved => client.setQueryData(profileKey(userId, storeId), saved),
  })
}
