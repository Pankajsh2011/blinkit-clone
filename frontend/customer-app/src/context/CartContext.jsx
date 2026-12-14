import React, { createContext, useContext, useState, useMemo } from 'react'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const [items, setItems] = useState([])
  const [coupon, setCoupon] = useState({ code: '', discount: 0 })

  function addItem(product, selectedUnit = null, selectedPrice = null, cuttingPreference = null, cuttingFee = 0) {
    const unit = selectedUnit || product.selectedUnit || product.unit || '1 pc'
    const basePrice = (selectedPrice !== null && selectedPrice !== undefined)
      ? Number(selectedPrice)
      : (product.selectedPrice !== null && product.selectedPrice !== undefined
          ? Number(product.selectedPrice)
          : (product.sellingPrice ?? product.selling_price ?? 0))
    const cutting = cuttingPreference || product.cuttingPreference || null
    const extraCutFee = (cutting && cutting !== 'Whole (No Cut)' && cutting !== 'Whole') ? Math.max(0, Number(cuttingFee || 0)) : 0
    const price = Math.max(0, basePrice) + extraCutFee
    const itemKey = `${product.id}__${unit}__${cutting || 'default'}`

    setItems((prev) => {
      const existing = prev.find((i) => (i.cartItemId && i.cartItemId === itemKey) || (!i.cartItemId && i.product_id === product.id && i.unit === unit))
      if (existing) {
        return prev.map((i) => ((i.cartItemId && i.cartItemId === itemKey) || (!i.cartItemId && i.product_id === product.id && i.unit === unit))
          ? { ...i, quantity: Math.max(1, Math.floor(Number(i.quantity || 0)) + 1) }
          : i)
      }
      return [...prev, {
        cartItemId: itemKey,
        product_id: product.id,
        product_name: product.name,
        categoryId: product.categoryId || product.category_id || null,
        unit: unit,
        unit_price: price,
        mrp: Number(product.mrp || price),
        cuttingPreference: cutting,
        cuttingFee: extraCutFee,
        imageUrl: product.imageUrl || product.image_url || '',
        quantity: 1
      }]
    })
  }

  function decrementItem(productOrId, selectedUnit = null, cuttingPreference = null) {
    let itemKey = null
    let prodId = null
    if (typeof productOrId === 'object' && productOrId !== null) {
      prodId = productOrId.id || productOrId.product_id
      const unit = selectedUnit || productOrId.selectedUnit || productOrId.unit || '1 pc'
      const cutting = cuttingPreference || productOrId.cuttingPreference || null
      itemKey = productOrId.cartItemId || `${prodId}__${unit}__${cutting || 'default'}`
    } else {
      prodId = productOrId
      if (selectedUnit) {
        itemKey = `${prodId}__${selectedUnit}__${cuttingPreference || 'default'}`
      }
    }

    setItems((prev) => prev
      .map((i) => {
        const matches = itemKey 
          ? (i.cartItemId === itemKey || (i.product_id === prodId && i.unit === selectedUnit))
          : (i.product_id === prodId)
        return matches ? { ...i, quantity: i.quantity - 1 } : i
      })
      .filter((i) => i.quantity > 0))
  }

  function updateItemCutting(cartItemId, newCutting) {
    setItems((prev) => prev.map((i) => {
      if (i.cartItemId === cartItemId || i.product_id === cartItemId) {
        return { ...i, cuttingPreference: newCutting }
      }
      return i
    }))
  }

  function getItemQty(productId, unit = null) {
    if (unit) {
      const found = items.find(i => i.product_id === productId && i.unit === unit)
      return found ? found.quantity : 0
    }
    return items.filter(i => i.product_id === productId).reduce((sum, i) => sum + i.quantity, 0)
  }

  function applyCoupon(code) {
    const clean = (code || '').trim().toUpperCase()
    if (clean === 'WELCOME100') {
      setCoupon({ code: 'WELCOME100', discount: 100 })
      return { success: true, message: '🎉 WELCOME100 applied! ₹100 OFF' }
    } else if (clean === 'FRESH50') {
      setCoupon({ code: 'FRESH50', discount: 50 })
      return { success: true, message: '🎉 FRESH50 applied! ₹50 OFF' }
    } else if (clean === 'FIRST20') {
      const disc = Math.round(itemsTotal * 0.20)
      setCoupon({ code: 'FIRST20', discount: disc })
      return { success: true, message: `🎉 FIRST20 applied! ₹${disc} OFF (20%)` }
    }
    return { success: false, message: 'Invalid coupon code. Try WELCOME100 or FRESH50' }
  }

  function removeCoupon() {
    setCoupon({ code: '', discount: 0 })
  }

  function clearCart() {
    setItems([])
    setCoupon({ code: '', discount: 0 })
  }

  const itemsTotal = useMemo(() => items.reduce((sum, i) => sum + i.unit_price * i.quantity, 0), [items])
  const itemCount = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items])
  const discountAmount = useMemo(() => Math.min(itemsTotal, coupon.discount), [itemsTotal, coupon])

  return (
    <CartContext.Provider value={{
      items,
      addItem,
      decrementItem,
      updateItemCutting,
      getItemQty,
      clearCart,
      itemsTotal,
      itemCount,
      coupon,
      applyCoupon,
      removeCoupon,
      discountAmount
    }}>
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside CartProvider')
  return ctx
}
