import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getCashClosing } from '../../api'
import { sessionKey } from '../../queries'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId

// O fechamento mistura vendas, carnes e contas: sempre busca de novo ao abrir.
export function useCashClosing(userId, storeId, date, allowed = true) {
  const client = useQueryClient()
  return useQuery({
    queryKey: ['cash-closing', userId, storeId, date],
    queryFn: ({ signal }) => getCashClosing(storeId, date, { signal }),
    enabled: () => allowed && Boolean(date) && currentUser(client, userId),
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
}
