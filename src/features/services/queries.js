import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  assignService, cancelService, completeService, createAssembler, createServiceType, getServiceProducts, getServiceRates,
  getServices, getServicesReport, getServiceTypes, markServiceProduct, saveServiceRate, updateAssembler, updateServiceType,
} from '../../api'
import { sessionKey } from '../../queries'
import useIdempotentOperation from '../../useIdempotentOperation'

const currentUser = (client, userId) => Boolean(userId) && client.getQueryData(sessionKey)?.id === userId
const key = (name, userId, storeId) => [name, userId, storeId]

function useScoped(name, userId, storeId, extra, queryFn, enabled = true) {
  const client = useQueryClient()
  return useQuery({
    queryKey: [...key(name, userId, storeId), ...extra],
    queryFn,
    enabled: () => enabled && currentUser(client, userId),
    staleTime: 0,
    placeholderData: previous => previous,
  })
}

export const useServiceTypes = (userId, storeId) =>
  useScoped('service-types', userId, storeId, [], ({ signal }) => getServiceTypes(storeId, { signal }))

export const useServiceRates = (userId, storeId, typeId) =>
  useScoped('service-rates', userId, storeId, [typeId], ({ signal }) => getServiceRates(storeId, typeId, { signal }), Boolean(typeId))

export const useServiceProducts = (userId, storeId, typeId, q, page) =>
  useScoped('service-products', userId, storeId, [typeId, q, page], ({ signal }) => getServiceProducts(storeId, typeId, { q, page, signal }), Boolean(typeId))

export const useServices = (userId, storeId, filters) =>
  useScoped('services', userId, storeId, [filters], ({ signal }) => getServices(storeId, { ...filters, signal }))

export const useServicesReport = (userId, storeId, filters, enabled) =>
  useScoped('services-report', userId, storeId, [filters], ({ signal }) => getServicesReport(storeId, { ...filters, signal }),
    enabled && Boolean(filters.from) && Boolean(filters.to))

function useRefreshing(userId, storeId, mutationFn, names) {
  const client = useQueryClient()
  return useMutation({
    mutationFn,
    onSuccess: () => Promise.all(names.map(name => client.invalidateQueries({ queryKey: key(name, userId, storeId) }))),
  })
}

export const useAssignService = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ id, ...change }) => assignService(storeId, id, change), ['services'])
export const useCompleteService = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ id, version }) => completeService(storeId, id, version), ['services', 'services-report'])
export const useCancelService = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ id, version }) => cancelService(storeId, id, version), ['services'])
export const useSaveServiceRate = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ typeId, groupId, ...rate }) => saveServiceRate(storeId, typeId, groupId, rate), ['service-rates'])
export const useMarkServiceProduct = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ typeId, productId, enabled }) => markServiceProduct(storeId, typeId, productId, enabled), ['service-products'])
export const useUpdateServiceType = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ id, ...change }) => updateServiceType(storeId, id, change), ['service-types'])
export const useUpdateProvider = (userId, storeId) =>
  useRefreshing(userId, storeId, ({ id, ...change }) => updateAssembler(storeId, id, change), ['assemblers'])

export function useCreateServiceType(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['service-type-registration', userId, storeId],
    mutationKey: ['create-service-type', userId, storeId],
    mutationFn: type => createServiceType(storeId, type),
    onSuccess: () => client.invalidateQueries({ queryKey: key('service-types', userId, storeId) }),
  })
}

export function useCreateProvider(userId, storeId) {
  const client = useQueryClient()
  return useIdempotentOperation({
    userId,
    operationKey: ['provider-registration', userId, storeId],
    mutationKey: ['create-provider', userId, storeId],
    mutationFn: provider => createAssembler(storeId, provider),
    onSuccess: () => client.invalidateQueries({ queryKey: key('assemblers', userId, storeId) }),
  })
}
