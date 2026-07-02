import React from 'react'
import { useCart } from '../context/CartContext.jsx'

export default function ProductCard({ product }) {
  const { items, addItem, decrementItem } = useCart()
  const inCart = items.find((i) => i.product_id === product.id)
  const discount = product.mrp > product.selling_price
    ? Math.round(100 * (product.mrp - product.selling_price) / product.mrp)
    : 0

  return (
    <div className="bg-white rounded-xl2 border border-ink/10 p-3 flex flex-col gap-2 hover:shadow-md transition-shadow">
      <div className="aspect-square bg-cream rounded-lg flex items-center justify-center overflow-hidden">
        {product.image_url ? (
          <img src={product.image_url} alt={product.name} className="object-cover w-full h-full" />
        ) : (
          <span className="text-3xl">🛒</span>
        )}
      </div>
      {discount > 0 && (
        <span className="text-[10px] font-semibold text-forest bg-mango/20 w-fit px-2 py-0.5 rounded-full">{discount}% OFF</span>
      )}
      <p className="text-sm font-medium leading-tight line-clamp-2">{product.name}</p>
      <p className="text-xs text-ink/50">{product.unit}</p>
      <div className="flex items-center justify-between mt-auto">
        <div>
          <span className="font-semibold text-sm">₹{product.selling_price}</span>
          {discount > 0 && <span className="text-xs text-ink/40 line-through ml-1">₹{product.mrp}</span>}
        </div>
        {!inCart ? (
          <button
            onClick={() => addItem(product)}
            className="text-xs font-semibold border border-forest text-forest rounded-lg px-3 py-1.5 hover:bg-forest hover:text-cream transition-colors"
          >
            ADD
          </button>
        ) : (
          <div className="flex items-center gap-2 bg-forest text-cream rounded-lg px-2 py-1">
            <button onClick={() => decrementItem(product.id)} className="w-5 font-bold">-</button>
            <span className="text-xs w-4 text-center">{inCart.quantity}</span>
            <button onClick={() => addItem(product)} className="w-5 font-bold">+</button>
          </div>
        )}
      </div>
    </div>
  )
}
