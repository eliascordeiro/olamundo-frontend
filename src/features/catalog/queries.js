import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createProduct, createStore, getPriceHistory, getProducts, getStore, getStores, updateProduct } from '../../api'
import { sessionKey } from '../../queries'

const storesKey = (userId) => ['stores', userId]
const storeKey = (userId, storeId) => ['store', userId, storeId]
const productsKey = (userId, storeId) => ['products', userId, storeId]
const priceHistoryKey = (userId, storeId, productId) => ['price-history', userId, storeId, productId]

function isCurrentUser(client, userId) {
  return Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
}

export function useStores(userId) {
  const client = useQueryClient()
  return useInfiniteQuery({
    queryKey: storesKey(userId),
    queryFn: ({ pageParam, signal }) => getStores({ page: pageParam, signal }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.hasNext ? lastPage.page + 1 : undefined,
    enabled: () => isCurrentUser(client, userId),
  })
}

export function useCreateStore(userId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (name) => createStore(name),
    onSuccess: () => isCurrentUser(client, userId) && client.invalidateQueries({ queryKey: storesKey(userId) }),
  })
}

export function useStore(userId, storeId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: storeKey(userId, storeId),
    queryFn: ({ signal }) => getStore(storeId, { signal }),
    enabled: () => Boolean(storeId) && isCurrentUser(client, userId),
    staleTime: 0,
  })
}

export function useProducts(userId, storeId, page, q = '') {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...productsKey(userId, storeId), { page, size: 20, q }],
    queryFn: ({ signal }) => getProducts(storeId, { page, q, signal }),
    enabled: () => Boolean(storeId) && isCurrentUser(client, userId),
    placeholderData: previous => previous,
  })
}

export function useProductSearch(userId, storeId, q) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...productsKey(userId, storeId), { q, size: 8 }],
    queryFn: ({ signal }) => getProducts(storeId, { size: 8, q, signal }),
    enabled: () => Boolean(storeId) && q.length >= 2 && isCurrentUser(client, userId),
  })
}

export function useCreateProduct(userId, storeId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (product) => createProduct(storeId, product),
    onSuccess: () => client.invalidateQueries({ queryKey: productsKey(userId, storeId) }),
  })
}

export function useUpdateProduct(userId, storeId, productId) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (changes) => updateProduct(storeId, productId, changes),
    onSuccess: () => Promise.all([
      client.invalidateQueries({ queryKey: productsKey(userId, storeId) }),
      client.invalidateQueries({ queryKey: priceHistoryKey(userId, storeId, productId) }),
    ]),
  })
}

export function usePriceHistory(userId, storeId, productId) {
  const client = useQueryClient()
  return useQuery({
    queryKey: priceHistoryKey(userId, storeId, productId),
    queryFn: ({ signal }) => getPriceHistory(storeId, productId, { signal }),
    enabled: () => Boolean(productId) && isCurrentUser(client, userId),
    staleTime: 0,
  })
}
