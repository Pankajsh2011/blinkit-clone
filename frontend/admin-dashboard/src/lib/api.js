const BASE_URL = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8000'

function authHeaders() {
  const token = localStorage.getItem('admin_token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...authHeaders(), ...(options.headers || {}) },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || err.detail || `Request failed: ${res.status}`)
  }
  return res.status === 204 ? null : res.json()
}

export const api = {
  login: (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),

  categories: () => request('/catalog/categories'),
  createCategory: (data) => request('/catalog/categories', { method: 'POST', body: JSON.stringify(data) }),
  products: () => request('/catalog/products'),
  createProduct: (data) => request('/catalog/products', { method: 'POST', body: JSON.stringify(data) }),
  updateProduct: (id, data) => request(`/catalog/products/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProduct: (id) => request(`/catalog/products/${id}`, { method: 'DELETE' }),

  darkStores: () => request('/catalog/dark-stores/nearest?lat=0&lng=0').catch(() => []), // placeholder list
  createDarkStore: (data) => request('/catalog/dark-stores', { method: 'POST', body: JSON.stringify(data) }),

  stock: (storeId) => request(`/inventory/stock/${storeId}`),
  upsertStock: (data) => request('/inventory/stock/upsert', { method: 'POST', body: JSON.stringify(data) }),

  orders: () => request('/orders/orders'),
  updateOrderStatus: (id, data) => request(`/orders/orders/${id}/status`, { method: 'PATCH', body: JSON.stringify(data) }),
}
