import React, { createContext, useContext, useState, useMemo } from 'react'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const [items, setItems] = useState([]) // { product_id, product_name, unit_price, quantity }

  function addItem(product) {
    setItems((prev) => {
      const existing = prev.find((i) => i.product_id === product.id)
      if (existing) {
        return prev.map((i) => i.product_id === product.id ? { ...i, quantity: i.quantity + 1 } : i)
      }
      return [...prev, { product_id: product.id, product_name: product.name, unit_price: product.selling_price, quantity: 1 }]
    })
  }

  function decrementItem(productId) {
    setItems((prev) => prev
      .map((i) => i.product_id === productId ? { ...i, quantity: i.quantity - 1 } : i)
      .filter((i) => i.quantity > 0))
  }

  function clearCart() { setItems([]) }

  const itemsTotal = useMemo(() => items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0), [items])
  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items])

  return (
    <CartContext.Provider value={{ items, addItem, decrementItem, clearCart, itemsTotal, itemCount }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
