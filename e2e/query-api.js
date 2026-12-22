export const marina = { id: 'user-marina', name: 'Marina Negócios', email: 'marina@example.com' }
export const bruno = { id: 'user-bruno', name: 'Bruno Negócios', email: 'bruno@example.com' }

export async function mockQueryApi(page, { user = null } = {}) {
  const state = {
    user,
    calls: [],
    sessionStatus: 200,
    loginStatus: 200,
    logoutStatus: 204,
    holdStores: null,
    stores: [],
    products: {},
    storesStatus: 200,
    storeStatus: {},
    productStatus: {},
    createProductStatus: 201,
    updateProductStatus: 200,
    priceHistory: {},
    productGroups: [],
    holdProducts: {},
    stock: {},
    stockHistory: {},
    stockStatus: {},
    stockHistoryStatus: {},
    moveStockStatus: 200,
    dropNextStockResponse: false,
    holdStock: {},
    orders: {},
    ordersStatus: {},
    orderStatus: {},
    createOrderStatus: 200,
    confirmOrderStatus: 200,
    cancelOrderStatus: 200,
    dropNextOrderResponse: false,
    dropNextConfirmResponse: false,
    dropNextCancelResponse: false,
    holdCancelResponse: null,
    holdOrders: {},
    customers: [],
    salespeople: [],
    paymentMethods: [],
    financingRates: {},
    orderPayments: {},
    receivables: [],
    payables: [],
    dailyExpenses: [],
    storeProfile: null,
    serviceTypes: [],
    serviceRates: [],
    serviceProducts: [],
    services: [],
    customerReceipts: [],
    goodsReceipts: [],
    purchaseOrders: [],
    cashClosings: {},
    suppliers: [],
    assemblers: [],
    addresses: [],
    orderDeliveries: {},
    reports: {},
    commissionRates: [],
  }
  await page.route('**/api/**', async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const path = url.pathname
    const method = request.method()
    state.calls.push({ path, method, url: request.url(), headers: request.headers(),
      body: method === 'POST' ? request.postDataJSON() : undefined })
    const respond = (status, body) => route.fulfill({
      status,
      ...(body === undefined ? {} : { contentType: 'application/json', body: JSON.stringify(body) }),
    })
    if (method === 'GET' && path === '/api/auth/me') {
      if (state.sessionStatus !== 200) return respond(state.sessionStatus, { message: 'API temporariamente indisponivel.' })
      return state.user ? respond(200, state.user) : respond(401, { message: 'Entre na sua conta.' })
    }
    if (method === 'GET' && path === '/api/auth/csrf') return respond(200, { token: 'test-csrf' })
    const slice = (items) => {
      const pageNumber = Number(url.searchParams.get('page') || 0)
      const size = Number(url.searchParams.get('size') || 20)
      return {
        content: items.slice(pageNumber * size, (pageNumber + 1) * size),
        page: pageNumber, size, hasNext: items.length > (pageNumber + 1) * size,
      }
    }
    if (method === 'GET' && path === '/api/stores') {
      const snapshot = slice(state.stores)
      if (state.holdStores) await state.holdStores
      return state.storesStatus === 200
        ? respond(200, snapshot)
        : respond(state.storesStatus, { message: 'Falha ao carregar lojas.' })
    }
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/payment-methods$/.test(path)) return respond(200, state.paymentMethods)
    if (method === 'POST' && /^\/api\/stores\/[^/]+\/payment-methods$/.test(path)) {
      const body = request.postDataJSON()
      const created = { id: crypto.randomUUID(), name: body.name, kind: body.kind, maxInstallments: body.maxInstallments, active: true, version: 0 }
      state.paymentMethods.push(created)
      return respond(201, created)
    }
    const defaultRoute = path.match(/^\/api\/stores\/[^/]+\/payment-methods\/([^/]+)\/default$/)
    if (defaultRoute && method === 'POST') {
      const value = request.postDataJSON().value
      state.paymentMethods = state.paymentMethods.map(item => ({ ...item, defaultMethod: item.id === defaultRoute[1] ? value : (value ? false : item.defaultMethod) }))
      return respond(200, state.paymentMethods)
    }
    const methodRoute = path.match(/^\/api\/stores\/[^/]+\/payment-methods\/([^/]+)(\/rates)?$/)
    if (methodRoute) {
      const found = state.paymentMethods.find(candidate => candidate.id === methodRoute[1])
      if (!found) return respond(404, { message: 'Forma nao encontrada.' })
      if (methodRoute[2]) {
        if (method === 'POST') state.financingRates[found.id] = request.postDataJSON().rates
        return respond(200, state.financingRates[found.id] ?? [])
      }
      if (method === 'POST') {
        const body = request.postDataJSON()
        Object.assign(found, { name: body.name, kind: body.kind, maxInstallments: body.maxInstallments, active: body.active, version: found.version + 1 })
        return respond(200, found)
      }
    }
    const paymentsRoute = path.match(/^\/api\/stores\/[^/]+\/orders\/([^/]+)\/payments$/)
    if (paymentsRoute) {
      const orderId = paymentsRoute[1]
      if (method === 'GET') return respond(200, state.orderPayments[orderId] ?? [])
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const saved = request.postDataJSON().payments.map(item => {
        const found = state.paymentMethods.find(candidate => candidate.id === item.methodId)
        return { id: crypto.randomUUID(), methodId: item.methodId, methodName: found.name, kind: found.kind,
          amount: item.amount, installments: item.installments, firstDueDate: item.firstDueDate ?? null,
          proposal: item.proposal ?? null, authorizationCode: item.authorizationCode ?? null,
          firstPaymentDays: item.firstPaymentDays ?? null }
      })
      state.orderPayments[orderId] = saved
      return respond(200, saved)
    }
    const receivablesRoute = path.match(/^\/api\/stores\/[^/]+\/receivables(?:\/([^/]+)\/pay)?$/)
    if (receivablesRoute) {
      const [, receivableId] = receivablesRoute
      if (method === 'GET') {
        const status = url.searchParams.get('status')
        return respond(200, slice(state.receivables.filter(item => !status || item.status === status)))
      }
      const item = state.receivables.find(candidate => candidate.id === receivableId)
      if (!item) return respond(404, { message: 'Conta nao encontrada.' })
      const body = request.postDataJSON()
      Object.assign(item, { status: 'PAID', paidAmount: body.paidAmount ?? item.amount, version: item.version + 1 })
      return respond(200, item)
    }
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/suppliers$/.test(path)) {
      const term = (url.searchParams.get('q') ?? '').toLowerCase()
      return respond(200, slice(state.suppliers.filter(item => item.name.toLowerCase().includes(term))))
    }
    const ordersRoute = path.match(/^\/api\/stores\/([^/]+)\/purchase-orders(?:\/([^/]+)(\/cancel)?)?$/)
    if (ordersRoute) {
      const [, storeId, orderId, cancel] = ordersRoute
      if (method === 'GET' && !orderId) {
        const status = url.searchParams.get('status')
        const supplier = url.searchParams.get('supplierId')
        const term = (url.searchParams.get('q') ?? '').toLowerCase()
        return respond(200, slice(state.purchaseOrders.filter(item => (!status || item.status === status)
          && (url.searchParams.get('pending') !== 'true' || ['OPEN', 'PARTIAL'].includes(item.status))
          && (!supplier || item.supplierId === supplier)
          && (!term || String(item.number) === term || item.supplierName.toLowerCase().includes(term)))))
      }
      if (method === 'GET') {
        const found = state.purchaseOrders.find(item => item.id === orderId)
        return found ? respond(200, found) : respond(404, { message: 'Pedido nao encontrado.' })
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (!orderId) {
        const supplier = state.suppliers.find(item => item.id === body.supplierId)
        const lines = body.lines.map((line, index) => {
          const product = state.products[storeId].find(item => item.id === line.productId)
          return { lineNo: index + 1, productId: product.id, productName: product.name, sku: product.sku, quantity: line.quantity,
            unitCost: line.unitCost, lineTotal: ((Math.round(Number(line.unitCost) * 100) * line.quantity) / 100).toFixed(2),
            receivedQuantity: 0, pendingQuantity: line.quantity }
        })
        const total = lines.reduce((sum, line) => sum + Math.round(Number(line.lineTotal) * 100), 0)
        const order = { id: body.requestId, storeId, number: state.purchaseOrders.length + 1, supplierId: body.supplierId,
          supplierName: supplier.name, orderDate: '2030-01-01', expectedDate: body.expectedDate, status: 'OPEN',
          total: (total / 100).toFixed(2), notes: body.notes ?? null, cancelReason: null, version: 0, lines }
        state.purchaseOrders.unshift(order)
        return respond(200, order)
      }
      const found = state.purchaseOrders.find(item => item.id === orderId)
      if (!found) return respond(404, { message: 'Pedido nao encontrado.' })
      if (cancel) Object.assign(found, { status: 'CANCELLED', cancelReason: body.reason, version: found.version + 1 })
      return respond(200, found)
    }
    const receiptsRoute = path.match(/^\/api\/stores\/([^/]+)\/goods-receipts(?:\/([^/]+)(\/cancel)?)?$/)
    if (receiptsRoute) {
      const [, storeId, receiptId, cancel] = receiptsRoute
      if (method === 'GET' && !receiptId) {
        const status = url.searchParams.get('status')
        const term = (url.searchParams.get('q') ?? '').toLowerCase()
        return respond(200, slice(state.goodsReceipts.filter(item => (!status || item.status === status)
          && (!term || item.documentNumber.toLowerCase().includes(term)))))
      }
      if (method === 'GET') {
        const found = state.goodsReceipts.find(item => item.id === receiptId)
        return found ? respond(200, found) : respond(404, { message: 'Entrada nao encontrada.' })
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (!receiptId) {
        const supplier = state.suppliers.find(item => item.id === body.supplierId)
        const lines = body.lines.map((line, index) => {
          const product = state.products[storeId].find(item => item.id === line.productId)
          const unit = Math.round(Number(line.unitCost) * 100)
          return { lineNo: index + 1, productId: product.id, productName: product.name, sku: product.sku, quantity: line.quantity,
            unitCost: line.unitCost, lineTotal: ((unit * line.quantity) / 100).toFixed(2), previousCost: product.cost ?? null,
            newCost: line.unitCost }
        })
        const total = lines.reduce((sum, line) => sum + Math.round(Number(line.lineTotal) * 100), 0)
        const receipt = { id: body.requestId, storeId, supplierId: body.supplierId, supplierName: supplier.name,
          documentNumber: body.documentNumber, documentDate: body.documentDate, total: (total / 100).toFixed(2), status: 'POSTED',
          notes: body.notes ?? null, cancelReason: null, version: 0, lines, payables: body.payment ? Array.from({ length: body.payment.installments },
            (_, index) => ({ id: crypto.randomUUID(), installment: index + 1, installments: body.payment.installments,
              amount: (total / 100 / body.payment.installments).toFixed(2), dueDate: body.payment.firstDueDate, status: 'OPEN' })) : [] }
        const linkedOrder = state.purchaseOrders.find(item => item.id === body.purchaseOrderId)
        if (linkedOrder) {
          Object.assign(receipt, { purchaseOrderId: linkedOrder.id, purchaseOrderNumber: linkedOrder.number })
          for (const line of body.lines) {
            const orderLine = linkedOrder.lines.find(item => item.productId === line.productId)
            orderLine.receivedQuantity += line.quantity
            orderLine.pendingQuantity -= line.quantity
          }
          linkedOrder.status = linkedOrder.lines.every(item => item.pendingQuantity === 0) ? 'RECEIVED' : 'PARTIAL'
        }
        state.goodsReceipts.unshift(receipt)
        return respond(200, receipt)
      }
      const found = state.goodsReceipts.find(item => item.id === receiptId)
      if (!found) return respond(404, { message: 'Entrada nao encontrada.' })
      if (cancel) Object.assign(found, { status: 'CANCELLED', cancelReason: body.reason, version: found.version + 1 })
      return respond(200, found)
    }
    const expensesRoute = path.match(/^\/api\/stores\/[^/]+\/daily-expenses(?:\/([^/]+)\/cancel)?$/)
    if (expensesRoute) {
      if (method === 'GET') {
        const date = url.searchParams.get('date')
        const items = state.dailyExpenses.filter(item => item.expenseDate === date)
        const total = items.filter(item => item.status === 'ACTIVE').reduce((sum, item) => sum + Math.round(Number(item.amount) * 100), 0)
        return respond(200, { date, total: (total / 100).toFixed(2), items })
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (!expensesRoute[1]) {
        const created = { id: crypto.randomUUID(), storeId: 'north', expenseDate: body.expenseDate, description: body.description,
          amount: body.amount, status: 'ACTIVE', version: 0 }
        state.dailyExpenses.push(created)
        return respond(200, created)
      }
      const item = state.dailyExpenses.find(candidate => candidate.id === expensesRoute[1])
      if (!item) return respond(404, { message: 'Despesa nao encontrada.' })
      Object.assign(item, { status: 'CANCELLED', version: item.version + 1 })
      return respond(200, item)
    }
    const customerReceiptsRoute = path.match(/^\/api\/stores\/[^/]+\/customer-receipts(?:\/([^/]+)(\/cancel)?)?$/)
    if (customerReceiptsRoute) {
      const [, receiptId, cancel] = customerReceiptsRoute
      if (method === 'GET') {
        if (receiptId) return respond(200, state.customerReceipts.find(item => item.id === receiptId))
        const term = (url.searchParams.get('q') ?? '').toLowerCase()
        const status = url.searchParams.get('status')
        return respond(200, slice(state.customerReceipts.filter(item => (!status || item.status === status)
          && (!term || item.customerName.toLowerCase().includes(term)))))
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (!receiptId) {
        const customer = state.customers.find(item => item.id === body.customerId)
        const created = { id: crypto.randomUUID(), storeId: 'north', number: state.customerReceipts.length + 1,
          customerId: body.customerId, customerName: customer?.name ?? 'Cliente', customerDocument: null,
          issueDate: body.issueDate, amount: body.amount, descriptionLines: body.descriptionLines,
          deliveryType: body.deliveryType, paymentMethod: body.paymentMethod, status: 'ISSUED', version: 0,
          items: body.items.map((item, index) => ({ line: index + 1, productCode: item.productCode ?? null,
            description: item.description, quantity: item.quantity })) }
        state.customerReceipts.push(created)
        return respond(200, created)
      }
      const item = state.customerReceipts.find(candidate => candidate.id === receiptId)
      if (!item || !cancel) return respond(404, { message: 'Recibo nao encontrado.' })
      Object.assign(item, { status: 'CANCELLED', version: item.version + 1 })
      return respond(200, item)
    }
    if (/^\/api\/stores\/[^/]+\/profile$/.test(path)) {
      const empty = { storeId: 'north', legalName: null, cnpj: null, stateRegistration: null, phone: null, whatsapp: null,
        email: null, zip: null, street: null, number: null, complement: null, neighborhood: null, city: null, state: null,
        terms: [], updatedAt: null }
      if (method === 'GET') return respond(200, state.storeProfile ?? empty)
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      state.storeProfile = { ...empty, ...request.postDataJSON(), updatedAt: new Date().toISOString() }
      return respond(200, state.storeProfile)
    }
    const customerDetailRoute = path.match(/^\/api\/stores\/[^/]+\/customers\/([^/]+)$/)
    if (method === 'GET' && customerDetailRoute) {
      const found = state.customers.find(item => item.id === customerDetailRoute[1])
      return found ? respond(200, found) : respond(404, { message: 'Cliente nao encontrado.' })
    }
    const serviceTypesRoute = path.match(/^\/api\/stores\/[^/]+\/service-types(?:\/([^/]+)(?:\/(rates|products)(?:\/([^/]+))?)?)?$/)
    if (serviceTypesRoute) {
      const [, typeId, sub, subId] = serviceTypesRoute
      if (method === 'GET') {
        if (!typeId) return respond(200, state.serviceTypes)
        if (sub === 'rates') return respond(200, state.serviceRates)
        const term = (url.searchParams.get('q') ?? '').toLowerCase()
        return respond(200, slice(state.serviceProducts.filter(item => item.name.toLowerCase().includes(term))))
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (!typeId) {
        const created = { id: crypto.randomUUID(), name: body.name, active: true, version: 0 }
        state.serviceTypes.push(created)
        return respond(200, created)
      }
      if (sub === 'rates') {
        const rate = state.serviceRates.find(item => item.groupId === subId)
        Object.assign(rate, { discount: Number(body.discount).toFixed(2), commission: Number(body.commission).toFixed(2) })
        return respond(200, state.serviceRates)
      }
      if (sub === 'products') {
        Object.assign(state.serviceProducts.find(item => item.productId === subId), { enabled: body.enabled })
        return respond(200, {})
      }
      const type = state.serviceTypes.find(item => item.id === typeId)
      Object.assign(type, { name: body.name, active: body.active, version: type.version + 1 })
      return respond(200, type)
    }
    const servicesRoute = path.match(/^\/api\/stores\/[^/]+\/services(?:\/(report)|\/([^/]+)\/(assign|complete|cancel))?$/)
    if (servicesRoute) {
      const [, report, jobId, step] = servicesRoute
      if (method === 'GET') {
        const status = url.searchParams.get('status')
        const rows = state.services.filter(item => !status || item.status === status)
        return respond(200, report ? state.services.filter(item => item.status === 'DONE') : slice(rows))
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      const job = state.services.find(item => item.id === jobId)
      if (!job) return respond(404, { message: 'Servico nao encontrado.' })
      if (body.version !== job.version) return respond(409, { message: 'Servico alterado em outra operacao.' })
      if (step === 'assign') {
        const provider = state.assemblers.find(item => item.id === body.providerId)
        Object.assign(job, { providerId: body.providerId, providerName: provider?.name ?? null, scheduledDate: body.scheduledDate ?? null, version: job.version + 1 })
      } else if (step === 'complete') {
        const parent = state.orderDeliveries[job.orderId]
        if (parent?.status === 'SCHEDULED') return respond(409, { message: 'Baixe a entrega antes de concluir o servico.' })
        if (parent) Object.assign(parent, { assemblyStatus: 'DONE', servicesDone: parent.servicesTotal })
        Object.assign(job, { status: 'DONE', completedAt: '2030-03-05T15:00:00Z', baseAmount: '1360.00', commissionRate: '6.50',
          commissionAmount: '88.40', version: job.version + 1 })
      } else Object.assign(job, { status: 'CANCELLED', version: job.version + 1 })
      return respond(200, job)
    }
    const payablesRoute = path.match(/^\/api\/stores\/[^/]+\/payables(?:\/([^/]+)\/(pay|cancel))?$/)
    if (payablesRoute) {
      const [, payableId, step] = payablesRoute
      if (method === 'GET') {
        const status = url.searchParams.get('status')
        const term = (url.searchParams.get('q') ?? '').toLowerCase()
        return respond(200, slice(state.payables.filter(item => (!status || item.status === status)
          && (!term || item.description.toLowerCase().includes(term)))))
      }
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (!step) {
        const total = Math.round(Number(body.total) * 100)
        const base = Math.floor(total / body.installments)
        const supplier = state.suppliers.find(item => item.id === body.supplierId)
        const created = Array.from({ length: body.installments }, (_, index) => {
          const amount = index === 0 ? total - base * (body.installments - 1) : base
          const due = new Date(`${body.firstDueDate}T12:00:00Z`)
          due.setUTCMonth(due.getUTCMonth() + index)
          const paid = body.paidNow === true
          return { id: crypto.randomUUID(), storeId: 'north', supplierId: body.supplierId ?? null, supplierName: supplier?.name ?? null,
            description: body.description, category: body.category ?? null, documentNumber: body.documentNumber ?? null,
            installment: index + 1, installments: body.installments, dueDate: due.toISOString().slice(0, 10),
            amount: (amount / 100).toFixed(2), status: paid ? 'PAID' : 'OPEN', paidAmount: paid ? (amount / 100).toFixed(2) : null,
            version: paid ? 1 : 0 }
        })
        state.payables.push(...created)
        return respond(200, created)
      }
      const item = state.payables.find(candidate => candidate.id === payableId)
      if (!item) return respond(404, { message: 'Conta a pagar nao encontrada.' })
      if (body.version !== item.version) return respond(409, { message: 'Conta alterada em outra operacao.' })
      if (step === 'pay') Object.assign(item, { status: 'PAID', paidAmount: body.paidAmount ?? item.amount, version: item.version + 1 })
      else Object.assign(item, { status: 'CANCELLED', version: item.version + 1 })
      return respond(200, item)
    }
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/assemblers$/.test(path)) return respond(200, state.assemblers)
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/customers\/[^/]+\/delivery-addresses$/.test(path)) return respond(200, state.addresses)
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/dispatch-sheets$/.test(path)) {
      return respond(200, url.searchParams.getAll('orderId').map((orderId, index) => ({ orderId, orderNumber: index + 1,
        items: [{ productId: 'two', sku: 'P2', productName: 'Outro Norte', quantity: 1, exitStoreName: null }],
        customerName: state.orderDeliveries[orderId]?.customerName ?? null, mobile: '41 99999-0000', phone: null,
        street: state.orderDeliveries[orderId]?.street ?? null, number: state.orderDeliveries[orderId]?.number ?? null,
        scheduledDate: state.orderDeliveries[orderId]?.scheduledDate ?? null, notes: null })))
    }
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/deliveries$/.test(path)) {
      const status = url.searchParams.get('status')
      return respond(200, slice(Object.values(state.orderDeliveries).filter(item => !status || item.status === status)))
    }
    const deliveryRoute = path.match(/^\/api\/stores\/([^/]+)\/orders\/([^/]+)\/delivery(?:\/(update|deliver))?$/)
    if (deliveryRoute) {
      const [, storeId, orderId, step] = deliveryRoute
      const current = state.orderDeliveries[orderId]
      if (method === 'GET') return current ? respond(200, current) : respond(404, { message: 'Entrega nao encontrada.' })
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      const address = state.addresses.find(item => item.id === body.addressId)
      if (!step || step === 'update') {
        if (step === 'update' && (!current || body.version !== current.version)) return respond(409, { message: 'Entrega alterada em outra operacao.' })
        const saved = { orderId, storeId, status: 'SCHEDULED', scheduledDate: body.scheduledDate, notes: body.notes ?? null,
          street: address?.street ?? null, number: address?.number ?? null, city: address?.city ?? null,
          assemblyStatus: current?.assemblyStatus ?? 'NONE', servicesTotal: current?.servicesTotal ?? 0, servicesDone: 0,
          assemblyDate: null, assemblerName: null, version: current ? current.version + 1 : 0,
          customerName: state.customers[0]?.name ?? null, orderTotal: '100.00' }
        state.orderDeliveries[orderId] = saved
        return respond(200, saved)
      }
      if (!current) return respond(404, { message: 'Entrega nao encontrada.' })
      if (step === 'deliver') Object.assign(current, { status: 'DELIVERED', version: current.version + 1 })
      return respond(200, current)
    }
    const orderServices = path.match(/^\/api\/stores\/[^/]+\/orders\/([^/]+)\/services$/)
    if (orderServices) {
      const orderId = orderServices[1]
      if (method === 'GET') return respond(200, state.services.filter(item => item.orderId === orderId))
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const body = request.postDataJSON()
      if (state.services.some(item => item.orderId === orderId && item.productId === body.productId && item.typeId === body.serviceTypeId && item.status !== 'CANCELLED')) {
        return respond(409, { message: 'O produto nao esta nesta venda ou ja tem este servico.' })
      }
      const type = state.serviceTypes?.find(item => item.id === body.serviceTypeId)
      const job = { id: `job-${state.services.length + 1}`, orderId, productId: body.productId, productName: 'Outro Norte', typeId: body.serviceTypeId,
        typeName: type?.name ?? 'Montagem', status: 'OPEN', providerId: null, providerName: null, scheduledDate: null, version: 0 }
      state.services.push(job)
      const parent = state.orderDeliveries[orderId]
      if (parent) Object.assign(parent, { assemblyStatus: 'PENDING', servicesTotal: (parent.servicesTotal ?? 0) + 1 })
      return respond(201, job)
    }
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/reports\/cash-closing$/.test(path)) {
      const day = url.searchParams.get('date')
      const none = { count: 0, amount: '0.00' }
      return respond(200, state.cashClosings[day] ?? { day, sales: none, cancelled: none, drafts: none, receivablesReceived: none,
        payablesPaid: none, payments: [], immediate: '0.00', cashBalance: '0.00' })
    }
    const reportRoute = path.match(/^\/api\/stores\/[^/]+\/reports\/([^/]+)$/)
    if (reportRoute && method === 'GET') {
      const seller = url.searchParams.get('salespersonId')
      const rows = state.reports[reportRoute[1]] ?? []
      return respond(200, seller ? rows.filter(row => !row.salespersonId || row.salespersonId === seller) : rows)
    }
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/commission-rates$/.test(path)) return respond(200, state.commissionRates)
    const rateRoute = path.match(/^\/api\/stores\/[^/]+\/commission-rates\/([^/]+)$/)
    if (rateRoute && method === 'POST') {
      if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
      const rate = state.commissionRates.find(item => item.groupId === rateRoute[1])
      if (!rate) return respond(404, { message: 'Grupo nao encontrado.' })
      const { commission } = request.postDataJSON()
      rate.storeRate = commission
      rate.effectiveRate = commission ?? rate.groupRate
      return respond(200, state.commissionRates)
    }
    const orderRoute = path.match(/^\/api\/stores\/([^/]+)\/orders(?:\/([^/]+)(\/confirm|\/cancel)?)?$/)
    if (method === 'GET' && /^\/api\/stores\/[^/]+\/sellers$/.test(path)) {
      return respond(200, state.salespeople.filter(item => item.active).map(item => ({ id: item.id, name: item.name })))
    }
    const lookupRoute = path.match(/^\/api\/stores\/([^/]+)\/(customers|salespeople)$/)
    if (lookupRoute && method === 'GET') {
      const items = lookupRoute[2] === 'customers' ? state.customers : state.salespeople
      const term = (url.searchParams.get('q') ?? '').toLowerCase()
      return respond(200, { content: items.filter(item => item.name.toLowerCase().includes(term)), page: 0, size: 20, hasNext: false })
    }
    if (orderRoute) {
      const [, storeId, orderId, action] = orderRoute
      const store = state.stores.find(item => item.id === storeId)
      if (!store || state.storeStatus[storeId]) return respond(404, { message: 'Loja nao encontrada.' })
      state.orders[storeId] ??= []
      const orders = state.orders[storeId]
      const order = orders.find(item => item.summary.id === orderId)
      if (method === 'GET') {
        if (orderId) {
          if (state.orderStatus[orderId]) return respond(state.orderStatus[orderId], { message: 'Falha ao consultar venda.' })
          return order ? respond(200, order) : respond(404, { message: 'Venda nao encontrado.' })
        }
        if (state.ordersStatus[storeId]) return respond(state.ordersStatus[storeId], { message: 'Falha ao listar vendas.' })
        const wanted = url.searchParams.get('status')
        const term = (url.searchParams.get('q') ?? '').toLowerCase()
        const snapshot = slice(orders.map(item => item.summary).filter(item => (!wanted || item.status === wanted)
          && (!term || (/^\d+$/.test(term) ? String(item.number) === term : (item.customerName ?? '').toLowerCase().includes(term)))))
        if (state.holdOrders[storeId]) await state.holdOrders[storeId]
        return respond(200, snapshot)
      }
      if (method === 'POST') {
        if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
        if (orderId && !['OWNER', 'MANAGER'].includes(store.role)) return respond(403, { message: 'Acesso negado.' })
        if (!orderId) {
          if (state.createOrderStatus !== 200) return respond(state.createOrderStatus, { message: 'Criacao de venda recusada.' })
          const body = request.postDataJSON()
          const previous = orders.find(item => item.summary.id === body.requestId)
          if (previous) return respond(200, previous)
          const decimal = cents => `${cents / 100n}.${(cents % 100n).toString().padStart(2, '0')}`
          const toCents = text => {
            const parts = String(text ?? '0').split('.')
            return BigInt(parts[0]) * 100n + BigInt((parts[1] ?? '').padEnd(2, '0'))
          }
          const items = body.items.map(item => {
            const product = state.products[storeId].find(product => product.id === item.productId)
            const cents = toCents(product.price)
            const discount = toCents(item.discount)
            return { productId: product.id, productName: product.name, sku: product.sku,
              quantity: Number(item.quantity), unitPrice: decimal(cents), discount: decimal(discount),
              lineTotal: decimal(cents * BigInt(item.quantity) - discount), unitCost: null,
              exitStoreId: item.exitStoreId ?? storeId, exitStoreName: state.stores.find(candidate => candidate.id === (item.exitStoreId ?? storeId))?.name ?? null }
          })
          const freight = toCents(body.freight)
          const cents = items.reduce((sum, item) => sum + BigInt(item.lineTotal.replace('.', '')), 0n) + freight
          const customer = state.customers.find(item => item.id === body.customerId)
          const seller = state.salespeople.find(item => item.id === body.salespersonId)
          const saved = { summary: { id: body.requestId, number: orders.length + 1, storeId, status: 'DRAFT', currency: 'BRL',
            total: decimal(cents), createdBy: state.user.id, createdAt: new Date().toISOString(),
            confirmedAt: null, confirmedBy: null, customerId: customer?.id ?? null, customerName: customer?.name ?? null,
            salespersonId: seller?.id ?? null, salespersonName: seller?.name ?? null, freight: decimal(freight),
            discount: decimal(items.reduce((sum, item) => sum + toCents(item.discount), 0n)) }, items }
          orders.unshift(saved)
          if (state.dropNextOrderResponse) {
            state.dropNextOrderResponse = false
            return route.abort('failed')
          }
          return respond(200, saved)
        }
        if (action === '/cancel') {
          if (!order) return respond(404, { message: 'Venda nao encontrado.' })
          if (state.cancelOrderStatus !== 200) return respond(state.cancelOrderStatus, { message: 'Cancelamento recusado.' })
          const reason = request.postDataJSON().reason?.trim()
          if (!reason || reason.length < 2 || reason.length > 500) return respond(400, { message: 'Motivo invalido.' })
          if (order.summary.status === 'CANCELLED') {
            return reason === order.summary.cancellationReason ? respond(200, order)
              : respond(409, { message: 'Venda ja cancelado com outro motivo. Consulte a venda.' })
          }
          if (order.summary.status === 'CONFIRMED') {
            if (order.items.some(item => (state.stock[`${storeId}/${item.productId}`] ?? 0) + item.quantity > 2147483647)) {
              return respond(409, { message: 'O saldo excederia o limite de 2147483647 unidades.' })
            }
            for (const item of order.items) {
              const key = `${storeId}/${item.productId}`
              state.stock[key] = (state.stock[key] ?? 0) + item.quantity
              state.stockHistory[key] ??= []
              state.stockHistory[key].unshift({ id: crypto.randomUUID(), storeId, productId: item.productId,
                type: 'IN', quantity: item.quantity, balanceAfter: state.stock[key],
                reason: `Cancelamento da venda ${orderId}`, userId: state.user.id,
                createdAt: new Date().toISOString() })
            }
          }
          Object.assign(order.summary, { status: 'CANCELLED', cancelledBy: state.user.id,
            cancelledAt: new Date().toISOString(), cancellationReason: reason })
          if (state.holdCancelResponse) await state.holdCancelResponse
          if (state.dropNextCancelResponse) {
            state.dropNextCancelResponse = false
            return route.abort('failed')
          }
          return respond(200, order)
        }
        if (action === '/confirm') {
          if (!order) return respond(404, { message: 'Venda nao encontrado.' })
          if (state.confirmOrderStatus !== 200) return respond(state.confirmOrderStatus, { message: 'Confirmacao recusada.' })
          if (order.summary.status === 'CANCELLED') return respond(409, { message: 'Venda cancelado nao pode ser confirmado.' })
          if (order.summary.status !== 'CONFIRMED') {
            if (order.items.some(item => (state.stock[`${storeId}/${item.productId}`] ?? 0) < item.quantity)) {
              return respond(409, { message: 'Saldo insuficiente para esta saida.' })
            }
            for (const item of order.items) {
              const key = `${storeId}/${item.productId}`
              state.stock[key] -= item.quantity
              state.stockHistory[key] ??= []
              state.stockHistory[key].unshift({ id: crypto.randomUUID(), storeId, productId: item.productId,
                type: 'OUT', quantity: item.quantity, balanceAfter: state.stock[key],
                reason: `Confirmacao da venda ${orderId}`, userId: state.user.id,
                createdAt: new Date().toISOString() })
            }
            order.summary.status = 'CONFIRMED'
            order.summary.confirmedAt = new Date().toISOString()
            order.summary.confirmedBy = state.user.id
          }
          if (state.dropNextConfirmResponse) {
            state.dropNextConfirmResponse = false
            return route.abort('failed')
          }
          return respond(200, order)
        }
      }
    }
    const stockRoute = path.match(/^\/api\/stores\/([^/]+)\/products\/([^/]+)\/stock(\/movements)?$/)
    if (stockRoute) {
      const [, storeId, productId, isHistory] = stockRoute
      const key = `${storeId}/${productId}`
      const store = state.stores.find((item) => item.id === storeId)
      const product = state.products[storeId]?.find((item) => item.id === productId)
      if (!store || !product || state.storeStatus[storeId]) return respond(404, { message: 'Produto nao encontrado.' })
      if (method === 'GET') {
        const status = isHistory ? state.stockHistoryStatus[key] : state.stockStatus[key]
        if (status) return respond(status, { message: 'Falha ao consultar estoque.' })
        const snapshot = isHistory ? slice(state.stockHistory[key] ?? [])
          : { storeId, productId, quantity: state.stock[key] ?? 0 }
        if (state.holdStock[key]) await state.holdStock[key]
        return respond(200, snapshot)
      }
      if (method === 'POST' && isHistory) {
        if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
        if (!['OWNER', 'MANAGER'].includes(store.role)) return respond(403, { message: 'Acesso negado.' })
        if (state.moveStockStatus !== 200) return respond(state.moveStockStatus, { message: 'Movimentacao recusada.' })
        const body = request.postDataJSON()
        state.stockHistory[key] ??= []
        const existing = state.stockHistory[key].find((item) => item.id === body.requestId)
        if (existing) return respond(200, existing)
        const next = (state.stock[key] ?? 0) + (body.type === 'IN' ? 1 : -1) * Number(body.quantity)
        if (next < 0) return respond(409, { message: 'Saldo insuficiente.' })
        const movement = { ...body, id: body.requestId, storeId, productId,
          quantity: Number(body.quantity), balanceAfter: next, userId: state.user.id,
          sequence: state.stockHistory[key].length + 1, createdAt: new Date().toISOString() }
        state.stock[key] = next
        state.stockHistory[key].unshift(movement)
        if (state.dropNextStockResponse) {
          state.dropNextStockResponse = false
          return route.abort('failed')
        }
        return respond(200, movement)
      }
    }
    const groupsRoute = path.match(/^\/api\/stores\/([^/]+)\/product-groups$/)
    if (groupsRoute && method === 'GET') return respond(200, state.productGroups)
    const productRoute = path.match(/^\/api\/stores\/([^/]+)\/products\/([^/]+)(\/price-history)?$/)
    if (productRoute) {
      const [, storeId, productId, isHistory] = productRoute
      const store = state.stores.find((item) => item.id === storeId)
      const product = state.products[storeId]?.find((item) => item.id === productId)
      if (!store || !product) return respond(404, { message: 'Produto nao encontrado.' })
      if (method === 'GET' && isHistory) return respond(200, state.priceHistory[productId] ?? [])
      if (method === 'GET') return respond(200, product)
      if (method === 'POST' && !isHistory) {
        if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
        if (!['OWNER', 'MANAGER'].includes(store.role)) return respond(403, { message: 'Acesso negado.' })
        if (state.updateProductStatus !== 200) return respond(state.updateProductStatus, { message: 'Produto alterado em outra operacao.' })
        const body = request.postDataJSON()
        if (body.version !== (product.version ?? 0)) return respond(409, { message: 'Produto alterado em outra operacao.' })
        if (Number(body.price) !== Number(product.price)) {
          state.priceHistory[productId] ??= []
          state.priceHistory[productId].unshift({ oldPrice: Number(product.price), newPrice: Number(body.price),
            oldCost: product.cost ?? null, newCost: body.cost === null ? null : Number(body.cost),
            changedBy: state.user.id, changedAt: new Date().toISOString() })
        }
        const { version, ...changes } = body
        Object.assign(product, changes, { version: version + 1, price: Number(body.price),
          cost: body.cost === null ? null : Number(body.cost) })
        return respond(200, product)
      }
    }
    const storeRoute = path.match(/^\/api\/stores\/([^/]+)(\/products)?$/)
    if (storeRoute) {
      const [, storeId, isProducts] = storeRoute
      const store = state.stores.find((item) => item.id === storeId)
      if (!store || state.storeStatus[storeId]) {
        return respond(state.storeStatus[storeId] || 404, { message: 'Loja nao encontrada.' })
      }
      if (method === 'GET' && !isProducts) return respond(200, store)
      if (method === 'GET' && isProducts) {
        const plain = text => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
        const words = plain(url.searchParams.get('q') ?? '').split(/\s+/).filter(Boolean)
        const snapshot = slice((state.products[storeId] ?? []).filter(item =>
          words.every(word => plain(item.name).includes(word) || plain(item.sku).includes(word))))
        if (state.holdProducts[storeId]) await state.holdProducts[storeId]
        if (state.productStatus[storeId]) {
          return respond(state.productStatus[storeId], { message: 'Falha ao carregar produtos.' })
        }
        return respond(200, snapshot)
      }
      if (method === 'POST' && isProducts) {
        if (request.headers()['x-csrf-token'] !== 'test-csrf') return respond(403, { message: 'CSRF ausente.' })
        if (!['OWNER', 'MANAGER'].includes(store.role)) return respond(403, { message: 'Acesso negado.' })
        if (state.createProductStatus !== 201) {
          return respond(state.createProductStatus, { message: 'SKU ja existe nesta loja.' })
        }
        const product = { ...request.postDataJSON(), id: crypto.randomUUID(), storeId, currency: 'BRL' }
        state.products[storeId] ??= []
        state.products[storeId].push(product)
        return respond(201, product)
      }
    }
    if (method === 'POST') {
      if (request.headers()['x-csrf-token'] !== 'test-csrf') {
        return respond(403, { message: 'Token CSRF ausente.' })
      }
      if (path === '/api/auth/register') return respond(201)
      if (path === '/api/auth/password/forgot') { (state.authCalls ??= []).push({ path, body: request.postDataJSON() }); return respond(202) }
      if (path === '/api/auth/password/reset') {
        (state.authCalls ??= []).push({ path, body: request.postDataJSON() })
        return state.resetStatus === 400 ? respond(400, { message: 'Link inválido ou expirado. Peça um novo e tente novamente.' }) : respond(204)
      }
      if (path === '/api/auth/email/verify') {
        (state.authCalls ??= []).push({ path, body: request.postDataJSON() })
        return state.verifyStatus === 400 ? respond(400, { message: 'Link inválido ou expirado. Peça um novo e tente novamente.' }) : respond(204)
      }
      if (path === '/api/auth/email/resend') { (state.authCalls ??= []).push({ path }); return respond(204) }
      if (path === '/api/auth/login') {
        if (state.loginStatus !== 200) return respond(state.loginStatus, { message: 'Credenciais invalidas.' })
        state.user = request.postDataJSON().email === bruno.email ? bruno : marina
        return respond(200, state.user)
      }
      if (path === '/api/auth/logout') {
        if (state.logoutStatus !== 204) return respond(state.logoutStatus, { message: 'Falha ao sair.' })
        state.user = null
        return respond(204)
      }
    }
    return respond(501, { message: `Rota nao prevista no teste: ${method} ${path}` })
  })
  return state
}
