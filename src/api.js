const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '')

const STATUS_MESSAGES = {
  401: 'Sua sessão expirou. Entre novamente para continuar.',
  403: 'Você não tem permissão para esta ação. Se o problema persistir, atualize a página e entre novamente.',
  404: 'Não encontramos este registro. Ele pode ter sido removido; atualize a lista.',
  429: 'Muitas tentativas em pouco tempo. Aguarde um instante e tente de novo.',
}

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request(path, options = {}) {
  let response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      credentials: 'include',
      headers: { ...options.headers },
      signal: options.signal
        ? AbortSignal.any([options.signal, AbortSignal.timeout(15000)])
        : AbortSignal.timeout(15000),
    })
  } catch (error) {
    if (options.signal?.aborted) throw error
    throw new ApiError(
      error.name === 'TimeoutError'
        ? 'O servidor demorou para responder. Tente novamente.'
        : 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
      0,
    )
  }
  if (!response.ok) {
    let message = STATUS_MESSAGES[response.status]
      ?? (response.status >= 500
        ? 'O servidor teve um problema ao processar a venda. Tente novamente em instantes.'
        : `Não foi possível concluir a solicitação (${response.status}).`)
    if (response.headers.get('content-type')?.includes('application/json')) {
      const body = await response.json()
      if (typeof body.message === 'string') message = body.message
    }
    throw new ApiError(message, response.status)
  }
  return response.status === 204 || response.headers.get('content-length') === '0'
    ? null
    : response.text().then((text) => (text ? JSON.parse(text) : null))
}

export const getCurrentUser = ({ signal } = {}) => request('/api/auth/me', { signal })

async function post(path, body) {
  const { token } = await request('/api/auth/csrf')
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
    body: JSON.stringify(body),
  })
}

async function remove(path) {
  const { token } = await request('/api/auth/csrf')
  return request(path, { method: 'DELETE', headers: { 'X-CSRF-TOKEN': token } })
}

export const login = (email, password) => post('/api/auth/login', { email, password })
export const register = (name, email, password) => post('/api/auth/register', { name, email, password })
export const logout = () => post('/api/auth/logout')
export const forgotPassword = (email) => post('/api/auth/password/forgot', { email })
export const resetPassword = (token, password) => post('/api/auth/password/reset', { token, password })
export const verifyEmail = (token) => post('/api/auth/email/verify', { token })
export const resendVerification = () => post('/api/auth/email/resend')
export const getStores = ({ page = 0, size = 20, signal } = {}) =>
  request(`/api/stores?page=${page}&size=${size}`, { signal })
export const getStore = (storeId, { signal } = {}) =>
  request(`/api/stores/${encodeURIComponent(storeId)}`, { signal })
export const createStore = (name) => post('/api/stores', { name })
export const getProducts = (storeId, { page = 0, size = 20, q = '', signal } = {}) =>
  request(`/api/stores/${encodeURIComponent(storeId)}/products?page=${page}&size=${size}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const createProduct = (storeId, product) =>
  post(`/api/stores/${encodeURIComponent(storeId)}/products`, product)
const productPath = (storeId, productId) =>
  `/api/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}`
export const updateProduct = (storeId, productId, changes) => post(productPath(storeId, productId), changes)
export const getPriceHistory = (storeId, productId, { signal } = {}) =>
  request(`${productPath(storeId, productId)}/price-history`, { signal })

const stockPath = (storeId, productId) =>
  `/api/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}/stock`
export const getStock = (storeId, productId, { signal } = {}) =>
  request(stockPath(storeId, productId), { signal })
export const getStockHistory = (storeId, productId, { page = 0, size = 20, signal } = {}) =>
  request(`${stockPath(storeId, productId)}/movements?page=${page}&size=${size}`, { signal })
export const moveStock = (storeId, productId, movement) =>
  post(`${stockPath(storeId, productId)}/movements`, movement)

const ordersPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/orders`
export const getOrders = (storeId, { page = 0, size = 20, status = '', q = '', signal } = {}) =>
  request(`${ordersPath(storeId)}?page=${page}&size=${size}${status ? `&status=${status}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getOrder = (storeId, orderId, { signal } = {}) =>
  request(`${ordersPath(storeId)}/${encodeURIComponent(orderId)}`, { signal })
export const createOrder = (storeId, order) => post(ordersPath(storeId), order)
export const confirmOrder = (storeId, orderId, body = {}) =>
  post(`${ordersPath(storeId)}/${encodeURIComponent(orderId)}/confirm`, body)
export const cancelOrder = (storeId, orderId, cancellation) =>
  post(`${ordersPath(storeId)}/${encodeURIComponent(orderId)}/cancel`, cancellation)

const paymentsBase = (storeId) => `/api/stores/${encodeURIComponent(storeId)}`
export const getPaymentMethods = (storeId, { signal } = {}) => request(`${paymentsBase(storeId)}/payment-methods`, { signal })
export const createPaymentMethod = (storeId, method) => post(`${paymentsBase(storeId)}/payment-methods`, method)
export const setDefaultPaymentMethod = (storeId, id, value) =>
  post(`${paymentsBase(storeId)}/payment-methods/${encodeURIComponent(id)}/default`, { value })
export const updatePaymentMethod = (storeId, id, method) => post(`${paymentsBase(storeId)}/payment-methods/${encodeURIComponent(id)}`, method)
export const getFinancingRates = (storeId, methodId, { signal } = {}) =>
  request(`${paymentsBase(storeId)}/payment-methods/${encodeURIComponent(methodId)}/rates`, { signal })
export const saveFinancingRates = (storeId, methodId, rates) =>
  post(`${paymentsBase(storeId)}/payment-methods/${encodeURIComponent(methodId)}/rates`, { rates })
export const getOrderPayments = (storeId, orderId, { signal } = {}) =>
  request(`${paymentsBase(storeId)}/orders/${encodeURIComponent(orderId)}/payments`, { signal })
export const replaceOrderPayments = (storeId, orderId, payments) =>
  post(`${paymentsBase(storeId)}/orders/${encodeURIComponent(orderId)}/payments`, { payments })
export const getReceivables = (storeId, { status = '', page = 0, size = 20, signal } = {}) =>
  request(`${paymentsBase(storeId)}/receivables?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}`, { signal })
export const payReceivable = (storeId, id, payoff) =>
  post(`${paymentsBase(storeId)}/receivables/${encodeURIComponent(id)}/pay`, payoff)

const payablesPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/payables`
export const getPayables = (storeId, { status = '', q = '', page = 0, size = 20, signal } = {}) =>
  request(`${payablesPath(storeId)}?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const createPayable = (storeId, payable) => post(payablesPath(storeId), payable)
export const payPayable = (storeId, id, payoff) => post(`${payablesPath(storeId)}/${encodeURIComponent(id)}/pay`, payoff)
export const cancelPayable = (storeId, id, change) => post(`${payablesPath(storeId)}/${encodeURIComponent(id)}/cancel`, change)

const receiptsPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/goods-receipts`
export const getGoodsReceipts = (storeId, { status = '', q = '', page = 0, size = 20, signal } = {}) =>
  request(`${receiptsPath(storeId)}?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getGoodsReceipt = (storeId, id, { signal } = {}) => request(`${receiptsPath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createGoodsReceipt = (storeId, receipt) => post(receiptsPath(storeId), receipt)
export const cancelGoodsReceipt = (storeId, id, cancellation) => post(`${receiptsPath(storeId)}/${encodeURIComponent(id)}/cancel`, cancellation)

const transfersPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/transfers`
export const getTransfers = (storeId, { status = '', q = '', page = 0, size = 20, signal } = {}) =>
  request(`${transfersPath(storeId)}?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getTransfer = (storeId, id, { signal } = {}) => request(`${transfersPath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createTransfer = (storeId, transfer) => post(transfersPath(storeId), transfer)
export const cancelTransfer = (storeId, id, cancellation) => post(`${transfersPath(storeId)}/${encodeURIComponent(id)}/cancel`, cancellation)

const purchaseOrdersPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/purchase-orders`
export const getPurchaseOrders = (storeId, { status = '', pending = false, supplierId = '', q = '', page = 0, size = 20, signal } = {}) =>
  request(`${purchaseOrdersPath(storeId)}?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}${pending ? '&pending=true' : ''}${supplierId ? `&supplierId=${encodeURIComponent(supplierId)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getPurchaseOrder = (storeId, id, { signal } = {}) => request(`${purchaseOrdersPath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createPurchaseOrder = (storeId, order) => post(purchaseOrdersPath(storeId), order)
export const cancelPurchaseOrder = (storeId, id, cancellation) => post(`${purchaseOrdersPath(storeId)}/${encodeURIComponent(id)}/cancel`, cancellation)

export const lookupStock = (storeId, q, { signal } = {}) =>
  request(`/api/stores/${encodeURIComponent(storeId)}/stock-lookup?q=${encodeURIComponent(q)}`, { signal })
const priceAdjustmentsPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/price-adjustments`
export const previewPriceAdjustment = (storeId, params) =>
  request(`${priceAdjustmentsPath(storeId)}/preview?${new URLSearchParams(params)}`)
export const applyPriceAdjustment = (storeId, adjustment) => post(priceAdjustmentsPath(storeId), adjustment)

const deliveryBase = (storeId) => `/api/stores/${encodeURIComponent(storeId)}`
const orderDeliveryPath = (storeId, orderId) => `${deliveryBase(storeId)}/orders/${encodeURIComponent(orderId)}/delivery`
export const getAssemblers = (storeId, { signal } = {}) => request(`${deliveryBase(storeId)}/assemblers`, { signal })
export const getDeliveries = (storeId, { status = '', page = 0, size = 20, signal } = {}) =>
  request(`${deliveryBase(storeId)}/deliveries?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}`, { signal })
export const getOrderDelivery = (storeId, orderId, { signal } = {}) => request(orderDeliveryPath(storeId, orderId), { signal })
export const scheduleDelivery = (storeId, orderId, delivery) => post(orderDeliveryPath(storeId, orderId), delivery)
export const updateDelivery = (storeId, orderId, delivery) => post(`${orderDeliveryPath(storeId, orderId)}/update`, delivery)
export const deliverDelivery = (storeId, orderId, version) => post(`${orderDeliveryPath(storeId, orderId)}/deliver`, { version })
export const getDispatchSheets = (storeId, orderIds) =>
  request(`${deliveryBase(storeId)}/dispatch-sheets?${orderIds.map(id => `orderId=${encodeURIComponent(id)}`).join('&')}`)
export const getOrderServices = (storeId, orderId, { signal } = {}) =>
  request(`${deliveryBase(storeId)}/orders/${encodeURIComponent(orderId)}/services`, { signal })
export const addOrderService = (storeId, orderId, service) =>
  post(`${deliveryBase(storeId)}/orders/${encodeURIComponent(orderId)}/services`, service)

const reportsBase = (storeId) => `/api/stores/${encodeURIComponent(storeId)}`
export const getReport = (storeId, kind, from, to, { salespersonId = '', signal } = {}) =>
  request(`${reportsBase(storeId)}/reports/${kind}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${salespersonId ? `&salespersonId=${encodeURIComponent(salespersonId)}` : ''}`, { signal })
export const getTableReport = (storeId, kind, params, { signal } = {}) =>
  request(`${reportsBase(storeId)}/reports/tables/${kind}?${new URLSearchParams(params)}`, { signal })
export const getCustomerHistory = (storeId, customerId, { signal } = {}) =>
  request(`${reportsBase(storeId)}/customers/${encodeURIComponent(customerId)}/history`, { signal })
export const getCashClosing = (storeId, date, { signal } = {}) =>
  request(`${reportsBase(storeId)}/reports/cash-closing?date=${encodeURIComponent(date)}`, { signal })
export const getCommissionRates = (storeId, { signal } = {}) => request(`${reportsBase(storeId)}/commission-rates`, { signal })
export const setCommissionRate = (storeId, groupId, commission) =>
  post(`${reportsBase(storeId)}/commission-rates/${encodeURIComponent(groupId)}`, { commission })

export const getSellers = (storeId, { signal } = {}) => request(`/api/stores/${encodeURIComponent(storeId)}/sellers`, { signal })
const salespeoplePath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/salespeople`
export const getSalespeople = (storeId, { page = 0, size = 20, signal } = {}) =>
  request(`${salespeoplePath(storeId)}?page=${page}&size=${size}`, { signal })
export const getSalesperson = (storeId, id, { signal } = {}) =>
  request(`${salespeoplePath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createSalesperson = (storeId, registration) => post(salespeoplePath(storeId), registration)
export const updateSalesperson = (storeId, id, update) =>
  post(`${salespeoplePath(storeId)}/${encodeURIComponent(id)}`, update)
export const linkSalesperson = (storeId, id, account) =>
  post(`${salespeoplePath(storeId)}/${encodeURIComponent(id)}/account`, account)
export const grantSellerAccess = (storeId, id, access) =>
  post(`${salespeoplePath(storeId)}/${encodeURIComponent(id)}/access`, access)
export const acceptSellerInvite = (invite) => post('/api/seller-invites/accept', invite)

const customersPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/customers`
export const getCustomers = (storeId, { page = 0, size = 20, q = '', signal } = {}) =>
  request(`${customersPath(storeId)}?page=${page}&size=${size}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getCustomer = (storeId, id, { signal } = {}) =>
  request(`${customersPath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createCustomer = (storeId, customer) => post(customersPath(storeId), customer)
export const updateCustomer = (storeId, id, customer) =>
  post(`${customersPath(storeId)}/${encodeURIComponent(id)}`, customer)

const addressesPath = (storeId, customerId) => `${customersPath(storeId)}/${encodeURIComponent(customerId)}/delivery-addresses`
export const getDeliveryAddresses = (storeId, customerId, { signal } = {}) =>
  request(addressesPath(storeId, customerId), { signal })
export const createDeliveryAddress = (storeId, customerId, address) => post(addressesPath(storeId, customerId), address)
export const updateDeliveryAddress = (storeId, customerId, id, address) =>
  post(`${addressesPath(storeId, customerId)}/${encodeURIComponent(id)}`, address)
export const deleteDeliveryAddress = (storeId, customerId, id, version) =>
  remove(`${addressesPath(storeId, customerId)}/${encodeURIComponent(id)}?version=${encodeURIComponent(version)}`)

const suppliersPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/suppliers`
export const getSuppliers = (storeId, { page = 0, size = 20, q = '', signal } = {}) =>
  request(`${suppliersPath(storeId)}?page=${page}&size=${size}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getSupplier = (storeId, id, { signal } = {}) =>
  request(`${suppliersPath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createSupplier = (storeId, supplier) => post(suppliersPath(storeId), supplier)
export const updateSupplier = (storeId, id, supplier) =>
  post(`${suppliersPath(storeId)}/${encodeURIComponent(id)}`, supplier)

const groupsPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/product-groups`
export const getProductGroups = (storeId, { signal } = {}) => request(groupsPath(storeId), { signal })
export const createProductGroup = (storeId, group) => post(groupsPath(storeId), group)
export const updateProductGroup = (storeId, id, group) =>
  post(`${groupsPath(storeId)}/${encodeURIComponent(id)}`, group)
export const createProductSubgroup = (storeId, groupId, subgroup) =>
  post(`${groupsPath(storeId)}/${encodeURIComponent(groupId)}/subgroups`, subgroup)
export const updateProductSubgroup = (storeId, groupId, id, subgroup) =>
  post(`${groupsPath(storeId)}/${encodeURIComponent(groupId)}/subgroups/${encodeURIComponent(id)}`, subgroup)

export const getPlatformOwners = ({ page = 0, size = 20, signal } = {}) =>
  request(`/api/platform/owners?page=${page}&size=${size}`, { signal })
export const createPlatformOwner = (owner) => post('/api/platform/owners', owner)
export const invitePlatformOwner = (id, email) =>
  post(`/api/platform/owners/${encodeURIComponent(id)}/invite`, { email })
export const acceptOwnerInvite = (invite) => post('/api/platform/invites/accept', invite)

const dailyExpensesPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/daily-expenses`
export const getDailyExpenses = (storeId, { date, signal } = {}) =>
  request(`${dailyExpensesPath(storeId)}?date=${encodeURIComponent(date)}`, { signal })
export const createDailyExpense = (storeId, expense) => post(dailyExpensesPath(storeId), expense)
export const cancelDailyExpense = (storeId, id, change) => post(`${dailyExpensesPath(storeId)}/${encodeURIComponent(id)}/cancel`, change)

const customerReceiptsPath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/customer-receipts`
export const getCustomerReceipts = (storeId, { status = '', q = '', page = 0, size = 20, signal } = {}) =>
  request(`${customerReceiptsPath(storeId)}?page=${page}&size=${size}${status ? `&status=${encodeURIComponent(status)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getCustomerReceipt = (storeId, id, { signal } = {}) =>
  request(`${customerReceiptsPath(storeId)}/${encodeURIComponent(id)}`, { signal })
export const createCustomerReceipt = (storeId, receipt) => post(customerReceiptsPath(storeId), receipt)
export const cancelCustomerReceipt = (storeId, id, change) => post(`${customerReceiptsPath(storeId)}/${encodeURIComponent(id)}/cancel`, change)

const storeProfilePath = (storeId) => `/api/stores/${encodeURIComponent(storeId)}/profile`
export const getStoreProfile = (storeId, { signal } = {}) => request(storeProfilePath(storeId), { signal })
export const saveStoreProfile = (storeId, profile) => post(storeProfilePath(storeId), profile)

const servicesBase = (storeId) => `/api/stores/${encodeURIComponent(storeId)}`
const id = value => encodeURIComponent(value)
export const createAssembler = (storeId, assembler) => post(`${servicesBase(storeId)}/assemblers`, assembler)
export const updateAssembler = (storeId, assemblerId, change) => post(`${servicesBase(storeId)}/assemblers/${id(assemblerId)}`, change)
export const getServiceTypes = (storeId, { signal } = {}) => request(`${servicesBase(storeId)}/service-types`, { signal })
export const createServiceType = (storeId, type) => post(`${servicesBase(storeId)}/service-types`, type)
export const updateServiceType = (storeId, typeId, change) => post(`${servicesBase(storeId)}/service-types/${id(typeId)}`, change)
export const getServiceRates = (storeId, typeId, { signal } = {}) =>
  request(`${servicesBase(storeId)}/service-types/${id(typeId)}/rates`, { signal })
export const saveServiceRate = (storeId, typeId, groupId, rate) =>
  post(`${servicesBase(storeId)}/service-types/${id(typeId)}/rates/${id(groupId)}`, rate)
export const getServiceProducts = (storeId, typeId, { q = '', page = 0, size = 20, signal } = {}) =>
  request(`${servicesBase(storeId)}/service-types/${id(typeId)}/products?page=${page}&size=${size}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const markServiceProduct = (storeId, typeId, productId, enabled) =>
  post(`${servicesBase(storeId)}/service-types/${id(typeId)}/products/${id(productId)}`, { enabled })
export const getServices = (storeId, { status = '', typeId = '', providerId = '', q = '', page = 0, size = 20, signal } = {}) =>
  request(`${servicesBase(storeId)}/services?page=${page}&size=${size}${status ? `&status=${status}` : ''}${typeId ? `&typeId=${id(typeId)}` : ''}${providerId ? `&providerId=${id(providerId)}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`, { signal })
export const getServicesReport = (storeId, { from, to, typeId = '', providerId = '', signal } = {}) =>
  request(`${servicesBase(storeId)}/services/report?from=${id(from)}&to=${id(to)}${typeId ? `&typeId=${id(typeId)}` : ''}${providerId ? `&providerId=${id(providerId)}` : ''}`, { signal })
export const assignService = (storeId, serviceId, change) => post(`${servicesBase(storeId)}/services/${id(serviceId)}/assign`, change)
export const completeService = (storeId, serviceId, version) => post(`${servicesBase(storeId)}/services/${id(serviceId)}/complete`, { version })
export const cancelService = (storeId, serviceId, version) => post(`${servicesBase(storeId)}/services/${id(serviceId)}/cancel`, { version })
