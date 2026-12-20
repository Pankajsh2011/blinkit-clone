import React, { useState, useMemo } from 'react'
import { useCart } from '../context/CartContext.jsx'

export default function ProductCard({ product, onClick, defaultCuttingFee = 10 }) {
  const { items, addItem, decrementItem } = useCart()

  const basePrice = product.sellingPrice ?? product.selling_price ?? 0
  const baseMrp = product.mrp ?? basePrice
  const baseUnit = product.unit || '1 pc'

  // Cutting support detection
  const isVegetable = Boolean(
    product.allowCutting ||
    product.categoryId === 'veg' ||
    (product.name && /bhindi|palak|tamatar|aloo|pyaaz|gajar|matar|lauki|kheera|gobhi|shimla|paneer|onion|potato|tomato|chilli|mirch|ginger|adrak|garlic|lahsun|lemon|nimbu|vegetable|sabzi/i.test(product.name))
  )
  const cuttingFee = product.cuttingPrice !== undefined && product.cuttingPrice !== null && !isNaN(Number(product.cuttingPrice))
    ? Math.max(0, Number(product.cuttingPrice))
    : Number(defaultCuttingFee || 10)
  const [showCutModal, setShowCutModal] = useState(false)
  const [selectedCutPref, setSelectedCutPref] = useState('Chopped')

  // Build selectable options (g / kg / pc)
  const options = useMemo(() => {
    if (product.variants && Array.isArray(product.variants) && product.variants.length > 0) {
      return product.variants.map(v => ({
        unit: v.unit,
        price: Number(v.price),
        mrp: Number(v.mrp || v.price)
      }))
    }
    // Auto options if unit has grams or kg
    const cleanUnit = (baseUnit || '').toLowerCase().trim()
    const match = cleanUnit.match(/^([\d\.]+)\s*(g|kg|pc|pack|dozen|l|ml)/i)
    if (match) {
      const num = parseFloat(match[1]) || 1
      const type = match[2].toLowerCase()
      if (type === 'g' || type === 'kg') {
        const grams = type === 'kg' ? num * 1000 : num
        const pricePerGram = basePrice / grams
        const mrpPerGram = baseMrp / grams
        return [
          { unit: '250 g', price: Math.max(1, Math.round(pricePerGram * 250)), mrp: Math.max(1, Math.round(mrpPerGram * 250)) },
          { unit: '500 g', price: Math.max(1, Math.round(pricePerGram * 500)), mrp: Math.max(1, Math.round(mrpPerGram * 500)) },
          { unit: '1 kg', price: Math.max(1, Math.round(pricePerGram * 1000)), mrp: Math.max(1, Math.round(mrpPerGram * 1000)) }
        ]
      }
      if (type === 'pc') {
        return [
          { unit: '1 pc', price: basePrice, mrp: baseMrp },
          { unit: '2 pcs', price: Math.round(basePrice * 1.9), mrp: Math.round(baseMrp * 2) }
        ]
      }
    }
    return [{ unit: baseUnit, price: basePrice, mrp: baseMrp }]
  }, [product, basePrice, baseMrp, baseUnit])

  const [selectedIdx, setSelectedIdx] = useState(0)
  const currentOption = options[selectedIdx] || options[0] || { unit: baseUnit, price: basePrice, mrp: baseMrp }

  const inCart = items.find((i) => i.product_id === product.id && i.unit === currentOption.unit)

  const price = currentOption.price
  const mrp = currentOption.mrp
  const imageUrl = product.imageUrl || product.image_url || ''
  const isOutOfStock = product.inStock === false

  const discount = mrp > price && mrp > 0
    ? Math.round(100 * (mrp - price) / mrp)
    : 0

  function handleAddClick(e) {
    e.stopPropagation()
    if (isOutOfStock) return
    if (isVegetable) {
      setShowCutModal(true)
    } else {
      addItem(product, currentOption.unit, currentOption.price)
    }
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-3 flex flex-col gap-1.5 shadow-2xs hover:shadow-lg hover:-translate-y-0.5 transition-all duration-200 cursor-pointer relative group" onClick={onClick}>
      <div className="aspect-square bg-[#f8fafc] rounded-xl flex items-center justify-center overflow-hidden relative p-1.5">
        {imageUrl ? (
          <img src={imageUrl} alt={product.name} className={`object-contain w-full h-full rounded-lg group-hover:scale-105 transition-transform duration-300 ${isOutOfStock ? 'opacity-45 grayscale' : ''}`} loading="lazy" />
        ) : (
          <span className={`text-3xl ${isOutOfStock ? 'opacity-45 grayscale' : ''}`}>🛒</span>
        )}

        {isOutOfStock && (
          <span className="absolute inset-x-2 top-1/2 -translate-y-1/2 text-center text-[10px] font-extrabold tracking-wide text-white bg-red-600/95 px-2 py-1 rounded-md shadow-sm">
            OUT OF STOCK
          </span>
        )}

        {discount > 0 && !isOutOfStock && (
          <span className="absolute top-1.5 left-1.5 text-[9px] font-extrabold text-white bg-gradient-to-r from-orange-500 to-rose-500 px-2 py-0.5 rounded-full shadow-xs">
            {discount}% OFF
          </span>
        )}

        {!isOutOfStock && (
          <span className="absolute top-1.5 right-1.5 text-[9px] font-bold text-forest bg-emerald-50 border border-emerald-200/80 px-1.5 py-0.5 rounded-full">
            ⚡ Fast
          </span>
        )}

        {isVegetable && !isOutOfStock && (
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setShowCutModal(true); }}
            className="absolute bottom-1.5 right-1.5 text-[9px] font-bold text-emerald-800 bg-white/95 border border-emerald-300 hover:bg-emerald-50 px-1.5 py-0.5 rounded-md shadow-2xs flex items-center gap-1 active:scale-95 transition-all"
            title="Choose custom vegetable cutting"
          >
            <span>🔪</span> Cut {cuttingFee === 0 ? '(Free)' : `(+₹${cuttingFee})`}
          </button>
        )}
      </div>

      <p className="text-xs sm:text-sm font-semibold leading-tight line-clamp-2 text-ink mt-0.5">{product.name}</p>

      {/* 🌟 Unit Selection Pills (g / kg / pc) */}
      <div className="flex flex-wrap gap-1 my-0.5" onClick={(e) => e.stopPropagation()}>
        {options.map((opt, idx) => (
          <button
            key={opt.unit}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={`text-[10px] px-1.5 py-0.5 rounded border font-semibold transition-all ${
              selectedIdx === idx
                ? 'bg-forest text-cream border-forest shadow-2xs scale-102'
                : 'bg-slate-50 text-ink/70 border-ink/15 hover:bg-slate-100'
            }`}
          >
            {opt.unit}
          </button>
        ))}
      </div>

      <div className="flex items-center justify-between mt-auto pt-1" onClick={(e) => e.stopPropagation()}>
        <div>
          <span className="font-extrabold text-sm text-ink">₹{price}</span>
          {discount > 0 && <span className="text-[11px] text-ink/40 line-through ml-1">₹{mrp}</span>}
        </div>

        {isOutOfStock ? (
          <button
            disabled
            className="text-[11px] font-bold border border-red-200 bg-red-50 text-red-600 rounded-lg px-2.5 py-1 cursor-not-allowed"
          >
            Out of Stock
          </button>
        ) : !inCart ? (
          <button
            onClick={handleAddClick}
            className="text-xs font-extrabold border border-forest/80 bg-emerald-50/70 text-forest rounded-full px-3.5 py-1 hover:bg-forest hover:text-cream active:scale-95 transition-all shadow-2xs"
          >
            + ADD
          </button>
        ) : (
          <div className="flex items-center gap-1.5 bg-forest text-cream rounded-full px-2.5 py-1 shadow-xs">
            <button 
              onClick={() => decrementItem(product, currentOption.unit)} 
              className="w-5 font-bold hover:opacity-80 active:scale-90"
            >
              -
            </button>
            <span className="text-xs w-4 text-center font-bold">{inCart.quantity}</span>
            <button 
              onClick={handleAddClick} 
              className="w-5 font-bold hover:opacity-80 active:scale-90"
            >
              +
            </button>
          </div>
        )}
      </div>

      {/* 🔪 VEGETABLE CUTTING MODAL POPUP */}
      {showCutModal && (
        <div 
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={(e) => { e.stopPropagation(); setShowCutModal(false); }}
        >
          <div 
            className="bg-white rounded-2xl max-w-xs w-full p-4 space-y-3 shadow-2xl border border-ink/10 text-left"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-between items-start border-b border-ink/10 pb-2">
              <div>
                <h4 className="font-bold text-sm text-ink flex items-center gap-1.5">
                  <span>🔪</span> Custom Vegetable Cutting
                </h4>
                <p className="text-[11px] text-ink/60">{product.name} ({currentOption.unit})</p>
              </div>
              <button 
                type="button" 
                onClick={() => setShowCutModal(false)}
                className="w-6 h-6 rounded-full bg-slate-100 flex items-center justify-center text-xs font-bold text-ink/60 hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold text-emerald-900">Fresh Cut & Hygiene Pack</p>
                <p className="text-[10px] text-emerald-700">Chef cuts & seals in air-tight container</p>
              </div>
              <span className="text-xs font-extrabold text-emerald-800 bg-white px-2 py-0.5 rounded-full border border-emerald-300">
                {cuttingFee === 0 ? 'FREE' : `+₹${cuttingFee}`}
              </span>
            </div>

            <p className="text-xs font-bold text-ink">Choose Cutting Style:</p>
            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {[
                { id: 'Chopped', label: 'Chopped', sub: 'बारीक कटी' },
                { id: 'Sliced', label: 'Sliced', sub: 'गोल स्लाइस' },
                { id: 'Diced', label: 'Diced', sub: 'छोटे क्यूब्स' },
                { id: 'Peeled', label: 'Peeled', sub: 'छिला हुआ' }
              ].map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCutPref(c.id)}
                  className={`p-2 rounded-xl border text-left transition-all ${
                    selectedCutPref === c.id
                      ? 'bg-forest text-cream border-forest font-bold shadow-xs'
                      : 'bg-slate-50 border-ink/15 text-ink hover:bg-slate-100'
                  }`}
                >
                  <p className="font-bold leading-tight">{c.label}</p>
                  <p className="text-[10px] opacity-75">{c.sub}</p>
                </button>
              ))}
            </div>

            <div className="space-y-1.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  addItem(product, currentOption.unit, currentOption.price, selectedCutPref, cuttingFee)
                  setShowCutModal(false)
                }}
                className="w-full bg-forest text-cream font-bold py-2.5 rounded-xl text-xs hover:opacity-90 shadow-sm"
              >
                Add with {selectedCutPref} {cuttingFee === 0 ? '(FREE Prep)' : `(+₹${cuttingFee})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  addItem(product, currentOption.unit, currentOption.price, 'Whole (No Cut)', 0)
                  setShowCutModal(false)
                }}
                className="w-full bg-slate-100 hover:bg-slate-200 text-ink/70 font-semibold py-2 rounded-xl text-xs"
              >
                No Cutting (Add Whole ₹0)
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
