import React, { useState, useEffect } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext.jsx'
import { getStoreSettings, getCategories } from '../lib/api.js'

export default function Cart() {
  const { items, addItem, decrementItem, itemsTotal } = useCart()
  const navigate = useNavigate()
  
  const [couponInput, setCouponInput] = useState('')
  const [appliedPromo, setAppliedPromo] = useState(null)
  const [discount, setDiscount] = useState(0)
  const [promoMsg, setPromoMsg] = useState(null)

  const [tip, setTip] = useState(0)
  const [customTip, setCustomTip] = useState('')
  const [isCustomTip, setIsCustomTip] = useState(false)
  const [tipSettings, setTipSettings] = useState({ allowCustomerTips: true, tipOptions: '10, 20, 30, 50' })

  const [storeSettings, setStoreSettings] = useState(null)
  const [categoryMap, setCategoryMap] = useState({})

  useEffect(() => {
    getStoreSettings().then(s => {
      if (s) {
        setStoreSettings(s)
        setTipSettings({
          allowCustomerTips: s.allowCustomerTips !== false,
          tipOptions: s.tipOptions || '10, 20, 30, 50'
        })
      }
    }).catch(() => {})

    getCategories().then(cats => {
      if (cats && Array.isArray(cats)) {
        const map = {}
        cats.forEach(c => {
          if (c.gstPercent !== undefined && c.gstPercent !== null && c.gstPercent !== '') {
            map[c.id] = Number(c.gstPercent)
          } else {
            const nameLower = (c.name || '').toLowerCase()
            if (nameLower.includes('veg') || nameLower.includes('fruit') || nameLower.includes('sabzi') || nameLower.includes('fresh')) {
              map[c.id] = 0
            } else {
              map[c.id] = 5
            }
          }
        })
        setCategoryMap(map)
      }
    }).catch(() => {})
  }, [])
  
  const [instructions, setInstructions] = useState('')
  const instructionOptions = ["Don't ring bell", "Leave at door", "Call upon arrival"]

  if (items.length === 0) {
    return (
      <div className="text-center py-16">
        <span className="text-5xl block mb-3">🛒</span>
        <p className="text-lg font-bold mb-1">Your cart is empty</p>
        <p className="text-xs text-ink/50 mb-4">Add fresh groceries, fruits & daily essentials to start</p>
        <Link to="/" className="bg-forest text-cream font-bold text-sm px-6 py-2.5 rounded-xl inline-block">
          Explore Products
        </Link>
      </div>
    )
  }

  const toNum = (val, fallback) => {
    if (val === undefined || val === null || val === '') return fallback
    const n = Number(val)
    return Number.isFinite(n) ? n : fallback
  }

  const freeDeliveryThreshold = toNum(storeSettings?.freeDeliveryThreshold, 200)
  const defaultDeliveryFee = toNum(storeSettings?.deliveryFee, 25)
  const isFreeDelivery = Number(itemsTotal) >= freeDeliveryThreshold || Number(itemsTotal) >= 200
  const amountNeededForFreeDelivery = isFreeDelivery ? 0 : Math.max(0, Math.min(freeDeliveryThreshold, 200) - Number(itemsTotal))
  const deliveryFee = isFreeDelivery ? 0 : defaultDeliveryFee
  const freebie = Number(itemsTotal) >= 500 ? "100g Dhaniya" : null

  // Configurable fees from admin
  const packagingFee = toNum(storeSettings?.packagingFee, 15)
  const platformFee = toNum(storeSettings?.platformFee, 5)
  const codFee = toNum(storeSettings?.codFee, 10)
  const defaultGstPercent = toNum(storeSettings?.defaultGstPercent, 5)

  // MRP Calculation & Item Savings
  const mrpTotal = items.reduce((sum, item) => sum + (Number(item.mrp || item.unit_price || 0) * Number(item.quantity || 1)), 0)
  const mrpSavings = Math.max(0, mrpTotal - itemsTotal)

  // Dynamic automatic GST calculation based on item category slab
  const gstAmount = items.reduce((sum, item) => {
    let slab = defaultGstPercent
    if (item.categoryId && categoryMap[item.categoryId] !== undefined) {
      slab = categoryMap[item.categoryId]
    } else {
      const name = (item.product_name || '').toLowerCase()
      if (name.includes('tamatar') || name.includes('aalu') || name.includes('pyaz') || name.includes('onion') || name.includes('potato') || name.includes('vegetable') || name.includes('fruit')) {
        slab = 0
      }
    }
    const lineTotal = Number(item.unit_price || 0) * Number(item.quantity || 1)
    return sum + (lineTotal * slab) / 100
  }, 0)

  // Online total calculation with cash round-off
  const rawOnlineTotal = Math.max(0, itemsTotal - discount) + packagingFee + deliveryFee + platformFee + gstAmount + tip
  const finalTotal = Math.round(rawOnlineTotal)
  const roundOff = Number((finalTotal - rawOnlineTotal).toFixed(2))

  // Total savings
  const deliverySavings = isFreeDelivery ? defaultDeliveryFee : 0
  const totalSavings = mrpSavings + discount + deliverySavings

  function handleCouponSubmit(e) {
    e.preventDefault()
    setPromoMsg(null)
    const code = couponInput.trim().toUpperCase()
    if (code === 'FRESH50') {
      setDiscount(50)
      setAppliedPromo(code)
      setPromoMsg({ success: true, message: "Coupon 'FRESH50' Applied!" })
    } else if (code === 'WELCOME10') {
      const calcDiscount = Math.floor(itemsTotal * 0.10)
      setDiscount(calcDiscount)
      setAppliedPromo(code)
      setPromoMsg({ success: true, message: `Coupon 'WELCOME10' Applied! Saved ₹${calcDiscount}` })
    } else {
      setPromoMsg({ success: false, message: "Invalid Coupon Code" })
    }
  }

  function removeCoupon() {
    setAppliedPromo(null)
    setDiscount(0)
    setCouponInput('')
    setPromoMsg(null)
  }

  return (
    <div className="max-w-lg mx-auto pb-10">
      <h2 className="text-xl font-bold mb-4">Your Cart ({items.length} items)</h2>

      {/* Freebies Banner */}
      {freebie && (
        <div className="bg-mango/20 border border-mango/50 rounded-xl p-3 mb-4 flex items-center gap-2">
          <span className="text-xl">🎁</span>
          <p className="text-sm font-bold text-forest">Free Gift Unlocked: {freebie}</p>
        </div>
      )}

      {/* Free Delivery Progress Bar */}
      <div className="bg-white rounded-xl2 border border-ink/10 p-3 mb-4 shadow-2xs">
        {amountNeededForFreeDelivery > 0 ? (
          <div>
            <p className="text-xs font-semibold text-ink/70">
              Add <span className="text-forest font-bold">₹{amountNeededForFreeDelivery.toFixed(0)}</span> more for <strong className="text-mango">FREE Delivery!</strong>
            </p>
            <div className="w-full bg-slate-100 h-1.5 rounded-full mt-2 overflow-hidden">
              <div className="bg-mango h-full rounded-full transition-all duration-300" style={{ width: `${Math.min(100, (itemsTotal / freeDeliveryThreshold) * 100)}%` }} />
            </div>
          </div>
        ) : (
          <p className="text-xs font-bold text-emerald-700 flex items-center gap-1">
            🎉 Congratulations! You unlocked <strong>FREE Delivery!</strong>
          </p>
        )}
      </div>

      {/* Cart Items List */}
      <div className="bg-white rounded-xl2 border border-ink/10 divide-y mb-4 shadow-2xs">
        {items.map((i, idx) => (
          <div key={i.cartItemId || idx} className="flex items-center justify-between p-3">
            <div className="pr-2">
              <p className="text-sm font-semibold text-ink">{i.product_name}</p>
              <div className="flex items-center gap-2 flex-wrap mt-0.5">
                <span className="text-[11px] text-ink/70 bg-slate-100 px-2 py-0.5 rounded font-bold">
                  {i.unit || '1 pc'}
                </span>
                <span className="text-xs text-ink/50">₹{i.unit_price}</span>
                {i.cuttingPreference && (
                  <span className="text-[10px] bg-emerald-50 text-emerald-800 border border-emerald-200 px-1.5 py-0.5 rounded font-bold flex items-center gap-1">
                    <span>🔪</span> {i.cuttingPreference}
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 bg-forest text-cream rounded-lg px-2.5 py-1 shadow-2xs">
              <button onClick={() => decrementItem(i.product_id, i.unit, i.cuttingPreference)} className="w-5 font-bold text-sm">-</button>
              <span className="text-xs w-4 text-center font-bold">{i.quantity}</span>
              <button onClick={() => addItem({ id: i.product_id, name: i.product_name, categoryId: i.categoryId, mrp: i.mrp }, i.unit, i.unit_price, i.cuttingPreference)} className="w-5 font-bold text-sm">+</button>
            </div>
          </div>
        ))}
      </div>

      {/* Delivery Instructions */}
      <div className="bg-white rounded-xl2 border border-ink/10 p-4 mb-4 shadow-2xs">
        <p className="text-xs font-bold text-ink mb-2">Delivery Instructions</p>
        <div className="flex flex-wrap gap-2">
          {instructionOptions.map(inst => (
            <button
              key={inst}
              onClick={() => setInstructions(instructions === inst ? '' : inst)}
              className={`text-xs px-3 py-1.5 rounded-full border transition-all ${instructions === inst ? 'bg-forest text-cream border-forest font-bold shadow-2xs' : 'bg-gray-50 text-gray-600 border-gray-200'}`}
            >
              {inst}
            </button>
          ))}
        </div>
      </div>

      {/* Promo Coupon Section */}
      <div className="bg-white rounded-xl2 border border-ink/10 p-4 mb-4 shadow-2xs">
        <p className="text-xs font-bold text-ink mb-2">🏷️ Offers & Promo Code</p>
        {appliedPromo ? (
          <div className="flex justify-between items-center bg-green-50 p-2.5 rounded-xl border border-green-200">
            <div>
              <p className="text-xs font-bold text-green-800">Coupon Code '{appliedPromo}' Applied!</p>
              <p className="text-[11px] text-green-700">Saved ₹{discount} on this order</p>
            </div>
            <button onClick={removeCoupon} className="text-xs text-red-600 font-bold underline">Remove</button>
          </div>
        ) : (
          <form onSubmit={handleCouponSubmit} className="flex gap-2">
            <input
              placeholder="Enter Code (e.g. FRESH50)"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              className="border border-ink/20 rounded-lg p-2 text-xs flex-1 uppercase font-semibold"
            />
            <button className="bg-forest text-cream font-semibold text-xs px-4 py-2 rounded-lg hover:opacity-90">Apply</button>
          </form>
        )}

        {promoMsg && !appliedPromo && (
          <p className={`text-xs mt-2 font-medium ${promoMsg.success ? 'text-green-700' : 'text-red-600'}`}>
            {promoMsg.message}
          </p>
        )}

        <div className="mt-3 flex gap-2 overflow-x-auto text-[11px]">
          <button type="button" onClick={() => { setCouponInput('WELCOME10'); handleCouponSubmit({preventDefault:()=>{}}) }} className="bg-mango/20 text-forest border border-mango/30 rounded-lg px-2.5 py-1 whitespace-nowrap font-medium">WELCOME10 (10% OFF)</button>
          <button type="button" onClick={() => { setCouponInput('FRESH50'); handleCouponSubmit({preventDefault:()=>{}}) }} className="bg-mango/20 text-forest border border-mango/30 rounded-lg px-2.5 py-1 whitespace-nowrap font-medium">FRESH50 (₹50 OFF)</button>
        </div>
      </div>

      {/* Rider Tip Section */}
      {tipSettings.allowCustomerTips && (
        <div className="bg-white rounded-xl2 border border-ink/10 p-4 mb-4 shadow-2xs">
          <div className="flex justify-between items-center mb-2">
            <p className="text-xs font-bold text-ink">Support Your Rider (Tip)</p>
            <span className="text-[10px] text-green-700 font-semibold bg-green-50 px-2 py-0.5 rounded-full border border-green-200">
              100% goes to rider
            </span>
          </div>
          <div className="flex flex-wrap gap-2 mb-2">
            {(tipSettings.tipOptions || '10, 20, 30, 50').split(',').map(s => parseInt(s.trim(), 10)).filter(n => !isNaN(n) && n > 0).map(amt => (
              <button
                key={amt}
                onClick={() => { setTip(tip === amt ? 0 : amt); setIsCustomTip(false); setCustomTip(''); }}
                className={`text-xs px-4 py-1.5 rounded-full border font-bold transition-colors ${tip === amt && !isCustomTip ? 'bg-forest text-cream border-forest' : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'}`}
              >
                ₹{amt}
              </button>
            ))}
            <button
              onClick={() => { setIsCustomTip(true); setTip(Number(customTip) || 0); }}
              className={`text-xs px-4 py-1.5 rounded-full border font-bold transition-colors ${isCustomTip ? 'bg-forest text-cream border-forest' : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'}`}
            >
              Custom
            </button>
          </div>
          {isCustomTip && (
            <input
              type="number"
              min="0"
              placeholder="Enter custom tip amount (₹)"
              value={customTip}
              onChange={(e) => {
                setCustomTip(e.target.value);
                setTip(Number(e.target.value) || 0);
              }}
              className="border border-gray-200 rounded-lg p-2 text-xs w-full mt-2 outline-none focus:border-forest"
            />
          )}
        </div>
      )}

      {/* Bill Summary (Zomato/Blinkit Style) */}
      <div className="bg-white rounded-2xl border border-ink/10 p-4 text-xs space-y-3 mb-4 shadow-2xs">
        <div className="flex items-center justify-between pb-2 border-b border-ink/10">
          <div className="flex items-center gap-1.5 font-bold text-sm text-ink">
            <span>🧾</span>
            <span>Bill Summary</span>
          </div>
          {totalSavings > 0 && (
            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
              Saving ₹{totalSavings.toFixed(0)}
            </span>
          )}
        </div>

        {/* Item Total */}
        <div className="flex justify-between items-center text-ink/80">
          <div>
            <span className="font-medium">Item total</span>
            {mrpSavings > 0 && (
              <p className="text-[10px] text-emerald-700">Saved ₹{mrpSavings.toFixed(0)} on MRP</p>
            )}
          </div>
          <div className="flex items-center gap-1.5 font-bold">
            {mrpSavings > 0 && (
              <span className="text-[11px] line-through text-ink/40">₹{mrpTotal.toFixed(0)}</span>
            )}
            <span>₹{itemsTotal.toFixed(2)}</span>
          </div>
        </div>

        {/* Store Packaging Charges */}
        <div className="flex justify-between items-start text-ink/80">
          <div>
            <span className="font-medium">Store packaging charges</span>
            <p className="text-[10px] text-ink/45">This is decided & charged by the store/firm</p>
          </div>
          <span className="font-semibold text-ink">₹{packagingFee.toFixed(2)}</span>
        </div>

        {/* Delivery Partner Fee */}
        <div className="flex justify-between items-start text-ink/80">
          <div>
            <span className="font-medium">Delivery partner fee</span>
            <p className="text-[10px] text-ink/45">
              {isFreeDelivery ? `Free delivery unlocked on orders above ₹${freeDeliveryThreshold}` : `Standard 15-minute quick delivery`}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {isFreeDelivery ? (
              <>
                <span className="line-through text-ink/40 font-semibold text-[11px]">₹{defaultDeliveryFee}</span>
                <span className="font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded text-[11px]">FREE</span>
              </>
            ) : (
              <span className="font-semibold text-ink">₹{deliveryFee.toFixed(2)}</span>
            )}
          </div>
        </div>

        {/* Platform Fee */}
        <div className="flex justify-between items-start text-ink/80">
          <div>
            <span className="font-medium">Platform fee</span>
            <p className="text-[10px] text-ink/45">Supports seamless app experience & tech</p>
          </div>
          <span className="font-semibold text-ink">₹{platformFee.toFixed(2)}</span>
        </div>

        {/* Pay on Delivery Fee Hint */}
        <div className="flex justify-between items-start text-ink/80 bg-amber-50/60 p-2.5 rounded-xl border border-amber-200/50">
          <div>
            <span className="font-medium text-amber-900">Pay on delivery (COD) fee</span>
            <p className="text-[10px] text-emerald-700 font-semibold flex items-center gap-1 mt-0.5">
              <span>🎉</span> Save ₹{codFee} by paying online now (Not added to Online Total)
            </p>
          </div>
          <div className="text-right">
            <span className="font-bold text-emerald-700">₹0 Online</span>
            <p className="text-[10px] text-amber-800">+₹{codFee} only on COD</p>
          </div>
        </div>

        {/* Govt. Taxes (GST) */}
        <div className="flex justify-between items-start text-ink/80">
          <div>
            <span className="font-medium">Govt. Taxes (GST)</span>
            <p className="text-[10px] text-ink/45">Calculated automatically as per category tax slabs (0% on vegetables & produce)</p>
          </div>
          <span className="font-semibold text-ink">₹{gstAmount.toFixed(2)}</span>
        </div>

        {/* Coupon Discount */}
        {discount > 0 && (
          <div className="flex justify-between items-center text-emerald-700 font-bold bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200/60">
            <div>
              <span>Coupon Discount ({appliedPromo})</span>
              <p className="text-[10px] font-normal text-emerald-600">Promo discount applied</p>
            </div>
            <span>-₹{discount.toFixed(2)}</span>
          </div>
        )}

        {/* Rider Tip */}
        {tip > 0 && (
          <div className="flex justify-between items-center text-amber-900 font-medium bg-amber-50/40 p-2.5 rounded-xl border border-amber-200/40">
            <div>
              <span>Rider Tip</span>
              <p className="text-[10px] text-amber-700">100% transferred to delivery hero</p>
            </div>
            <span className="font-bold">₹{tip.toFixed(2)}</span>
          </div>
        )}

        {/* Cash Round Off */}
        {roundOff !== 0 && (
          <div className="flex justify-between items-center text-ink/50 text-[11px] pt-1">
            <span>Cash round off</span>
            <span className="font-mono">{roundOff > 0 ? `+₹${roundOff.toFixed(2)}` : `-₹${Math.abs(roundOff).toFixed(2)}`}</span>
          </div>
        )}

        {/* To Pay */}
        <div className="flex justify-between items-center text-sm font-extrabold text-ink border-t border-ink/10 pt-3">
          <div className="flex flex-col">
            <span className="text-base text-forest">To Pay</span>
            <span className="text-[10px] text-ink/40 font-normal">Inclusive of all taxes & charges</span>
          </div>
          <span className="text-xl text-forest font-extrabold">₹{finalTotal.toFixed(0)}</span>
        </div>

        {/* Savings Highlight Banner (Exact match to reference image) */}
        {totalSavings > 0 && (
          <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl p-3 text-xs font-bold flex items-center gap-2 mt-2 shadow-2xs">
            <span className="text-base">🎉</span>
            <span className="leading-snug">
              You saved ₹{totalSavings.toFixed(0)} on this order{deliverySavings > 0 ? `, including ₹${deliverySavings} with Free Delivery` : ''}!
            </span>
          </div>
        )}
      </div>

      <button
        onClick={() => navigate('/checkout', {
          state: {
            discount,
            tip,
            instructions,
            freebie,
            deliveryFee,
            packagingFee,
            platformFee,
            codFee,
            gstAmount,
            roundOff,
            finalTotal,
            appliedPromo
          }
        })}
        className="w-full bg-mango text-forest font-bold rounded-xl2 py-3.5 shadow-md text-sm hover:opacity-95 transition-all flex items-center justify-between px-5"
      >
        <span>Proceed to Checkout</span>
        <span className="text-base font-extrabold">₹{finalTotal.toFixed(0)} →</span>
      </button>
    </div>
  )
}
