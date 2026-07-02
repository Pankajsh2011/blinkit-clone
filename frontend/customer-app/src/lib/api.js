const BASE_URL = import.meta.env.VITE_API_GATEWAY_URL || 'http://localhost:8000'

function authHeaders() {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(options.headers || {}),
    },
  })
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.detail?.message || err.detail || `Request failed: ${res.status}`)
  }
  return res.status === 204 ? null : res.json()
}

export const api = {
  register: (data) => request('/auth/register', { method: 'POST', body: JSON.stringify(data) }),
  login: (data) => request('/auth/login', { method: 'POST', body: JSON.stringify(data) }),
  me: () => request('/auth/me'),

  categories: () => request('/catalog/categories'),
  products: (categoryId, search) => {
    const params = new URLSearchParams()
    if (categoryId) params.set('category_id', categoryId)
    if (search) params.set('search', search)
    return request(`/catalog/products?${params}`)
  },
  nearestStore: (lat, lng) => request(`/catalog/dark-stores/nearest?lat=${lat}&lng=${lng}`),

  placeOrder: (data) => request('/orders/orders', { method: 'POST', body: JSON.stringify(data) }),
  myOrders: (customerId) => request(`/orders/orders?customer_id=${customerId}`),
  getOrder: (orderId) => request(`/orders/orders/${orderId}`),
}

export { BASE_URL }
