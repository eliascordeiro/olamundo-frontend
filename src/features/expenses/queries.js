import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { cancelDailyExpense, createDailyExpense, getDailyExpenses } from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const expensesKey = (userId, storeId) => ['daily-expenses', userId, storeId]

export function useDailyExpenses(userId, storeId, date, allowed = true) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...expensesKey(userId, storeId), { date }],
    queryFn: ({ signal }) => getDailyExpenses(storeId, { date, signal }),
    enabled: () => allowed && Boolean(date) && currentUser(client, userId),
    staleTime: 0,
    placeholderData: (previous) => previous,
  })
}

export function useCreateDailyExpense(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['daily-expense-registration', userId, storeId],
    mutationKey: ['create-daily-expense', userId, storeId],
    mutationFn: expense => createDailyExpense(storeId, expense),
    onSuccess: () => client.invalidateQueries({ queryKey: expensesKey(userId, storeId) }),
  })
}

export function useCancelDailyExpense(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...change }) => cancelDailyExpense(storeId, id, change),
    onSuccess: () => client.invalidateQueries({ queryKey: expensesKey(userId, storeId) }),
  })
}
