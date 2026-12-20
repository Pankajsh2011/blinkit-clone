import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { getCategories, getProducts, getStoreSettings, getNearestStore } from '../lib/api.js'
import ProductCard from '../components/ProductCard.jsx'
import { useCart } from '../context/CartContext.jsx'
import { useAuth } from '../context/AuthContext.jsx'

function getCategoryIconUrl(name) {
  const n = String(name || '').toLowerCase().trim()
  if (n.includes('paan')) return '/categories/paan-corner.png'
  if (n.includes('ice cream')) return '/categories/ice-creams.png'
  if (n.includes('pastr') || (n.includes('cake') && !n.includes('bakery'))) return '/categories/cakes-pastries.png'
  if (n === 'eggs' || n === 'egg' || (n.includes('egg') && !n.includes('dairy') && !n.includes('bread'))) return '/categories/eggs.png'
  if (n.includes('masala') || n.includes('oil') || n.includes('spice') || n.includes('ghee')) return '/categories/masala-oil-more.png'
  if (n.includes('tea') || n.includes('coffee') || n.includes('chai')) return '/categories/tea-coffee-milk.png'
  if (n.includes('dairy') || n.includes('bread') || n.includes('egg') || n.includes('curd') || n.includes('paneer')) return '/categories/dairy-bread-eggs.png'
  if (n.includes('fruit') || n.includes('veg') || n.includes('sabzi')) return '/categories/fruits-vegetables.png'
  if (n.includes('cold') || n.includes('drink') || n.includes('juice') || n.includes('beverage') || n.includes('water')) return '/categories/cold-drinks-juices.png'
  if (n.includes('snack') || n.includes('munch') || n.includes('chip') || n.includes('namkeen')) return '/categories/snacks-munchies.png'
  if (n.includes('breakfast') || n.includes('instant') || n.includes('frozen') || n.includes('noodle') || n.includes('cereal')) return '/categories/breakfast-instant-food.png'
  if (n.includes('sweet') || n.includes('choc') || n.includes('candy') || n.includes('mithai')) return '/categories/sweet-tooth.png'
  if (n.includes('bakery') || n.includes('biscuit') || n.includes('cookie') || n.includes('cake')) return '/categories/bakery-biscuits.png'
  if (n.includes('atta') || n.includes('rice') || n.includes('dal') || n.includes('grain') || n.includes('grocery')) return '/categories/atta-rice-dal.png'
  if (n.includes('sauce') || n.includes('spread') || n.includes('jam') || n.includes('ketchup')) return '/categories/sauces-spreads.png'
  if (n.includes('chicken') || n.includes('meat') || n.includes('fish') || n.includes('seafood')) return '/categories/chicken-meat-fish.png'
  if (n.includes('organic') || n.includes('healthy') || n.includes('dry fruit')) return '/categories/organic-healthy-living.png'
  if (n.includes('baby') || n.includes('diaper')) return '/categories/baby-care.png'
  if (n.includes('pharma') || n.includes('medicine') || n.includes('wellness') || n.includes('health')) return '/categories/pharma-wellness.png'
  if (n.includes('clean') || n.includes('wash') || n.includes('detergent')) return '/categories/cleaning-essentials.png'
  if (n.includes('home') || n.includes('office') || n.includes('stationery')) return '/categories/home-office.png'
  if (n.includes('personal') || n.includes('bath') || n.includes('soap') || n.includes('shampoo') || n.includes('care')) return '/categories/personal-care.png'
  if (n.includes('pet') || n.includes('dog') || n.includes('cat')) return '/categories/pet-care.png'
  return null
}

export default function Home() {
  const { user } = useAuth()
  const [categories, setCategories] = useState([])
  const [activeCategory, setActiveCategory] = useState(null)
  const [products, setProducts] = useState([])
  const [loadingProducts, setLoadingProducts] = useState(true)
  const [search, setSearch] = useState('')
  const [error, setError] = useState(null)
  const [storeSettings, setStoreSettings] = useState(null)
  const [activeStoreId, setActiveStoreId] = useState(null)
  const [storesRanked, setStoresRanked] = useState([])

  const [selectedProduct, setSelectedProduct] = useState(null)
  const [modalUnitIdx, setModalUnitIdx] = useState(0)
  const [modalCuttingPref, setModalCuttingPref] = useState('Whole (No Cut)')
  const [modalAddons, setModalAddons] = useState([])
  const [iosModalApp, setIosModalApp] = useState(null)

  const customerApkUrl = storeSettings?.customerApkUrl || 'https://github.com/Pankajsh2011/blinkit-clone/releases/latest/download/FreshTokry-Customer.apk'
  const partnerApkUrl = storeSettings?.partnerApkUrl || 'https://github.com/Pankajsh2011/blinkit-clone/releases/latest/download/FreshTokry-Partner.apk'
  const customerIosUrl = storeSettings?.customerIosUrl || 'https://github.com/Pankajsh2011/blinkit-clone/releases/latest/download/FreshTokry-Customer.ipa'
  const partnerIosUrl = storeSettings?.partnerIosUrl || 'https://github.com/Pankajsh2011/blinkit-clone/releases/latest/download/FreshTokry-Partner.ipa'

  useEffect(() => {
    getCategories().then((cats) => {
      const seen = new Set()
      setCategories((cats || []).filter((c) => {
        const key = (c.name || '').trim().toLowerCase()
        if (!key || seen.has(key)) return false
        seen.add(key)
        return true
      }))
    }).catch((e) => setError(e.message))
    getStoreSettings().then(setStoreSettings).catch(() => {})
    const updateNearestFromCoords = (lat, lng) => {
      getNearestStore(lat, lng)
        .then((store) => {
          if (store?.id) setActiveStoreId(store.id)
          if (store?.storesRanked) setStoresRanked(store.storesRanked)
        })
        .catch(() => {})
    }
    try {
      const savedLoc = JSON.parse(localStorage.getItem('freshtokry_location') || 'null')
      updateNearestFromCoords(savedLoc?.lat || 29.1492, savedLoc?.lng || 75.7217)
    } catch {
      updateNearestFromCoords(29.1492, 75.7217)
    }
    const onLocUpdated = (e) => {
      if (e?.detail?.lat && e?.detail?.lng) {
        updateNearestFromCoords(e.detail.lat, e.detail.lng)
      }
    }
    window.addEventListener('freshtokry:location-updated', onLocUpdated)
    return () => window.removeEventListener('freshtokry:location-updated', onLocUpdated)
  }, [])

  useEffect(() => {
    let cancelled = false
    setLoadingProducts(true)
    getProducts(activeCategory, '', activeStoreId, storesRanked)
      .then((list) => { if (!cancelled) setProducts(list) })
      .catch((e) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoadingProducts(false) })
    return () => { cancelled = true }
  }, [activeCategory, activeStoreId, storesRanked])

  const visibleProducts = search.trim()
    ? products.filter((p) => (p.name || '').toLowerCase().includes(search.trim().toLowerCase()))
    : products

  function openProductDetails(p) {
    setSelectedProduct(p)
    setModalUnitIdx(0)
    setModalCuttingPref('Whole (No Cut)')
    setModalAddons([])
    window.history.pushState({ modal: 'product-details', productId: p.id }, '')
  }

  function closeProductDetails() {
    if (selectedProduct) {
      setSelectedProduct(null)
      if (window.history.state?.modal === 'product-details') {
        window.history.back()
      }
    }
  }

  useEffect(() => {
    function handlePopState(e) {
      if (selectedProduct) {
        setSelectedProduct(null)
      }
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [selectedProduct])

  return (
    <div>
      {/* Sticky-feel Modern Search Bar */}
      <div className="mb-4 relative">
        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 text-base pointer-events-none">🔍</span>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search for vegetables, fruits, atta, milk, chips..."
          className="w-full bg-white border border-slate-200/90 rounded-2xl pl-11 pr-10 py-3.5 text-ink text-sm outline-none shadow-xs focus:border-forest focus:ring-2 focus:ring-forest/15 transition-all"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 hover:text-ink bg-slate-100 w-6 h-6 rounded-full flex items-center justify-center"
          >
            ✕
          </button>
        )}
      </div>

      {/* Pro Hero Offer Banner (Hindi - First 100 Downloads & Verified Login Offer) */}
      {!activeCategory && !search && (
        <div className="bg-gradient-to-br from-[#0a2e22] via-[#124e3a] to-[#1a6e51] rounded-3xl p-5 sm:p-7 mb-6 text-cream relative overflow-hidden shadow-lg border border-emerald-400/20">
          <div className="absolute -right-12 -top-12 w-56 h-56 bg-amber-400/20 rounded-full blur-3xl pointer-events-none" />
          <div className="absolute left-1/3 -bottom-16 w-48 h-48 bg-emerald-300/15 rounded-full blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-2 bg-amber-400/20 backdrop-blur-xs border border-amber-300/35 text-amber-200 text-[11px] sm:text-xs font-extrabold px-3.5 py-1 rounded-full">
                <span>🎁</span>
                <span>पहले 100 डाउनलोड्स • सीमित समय ऑफर</span>
              </div>

              <h1 className="text-xl sm:text-3xl font-extrabold leading-snug tracking-tight text-white">
                ऐप डाउनलोड + वेरिफाइड लॉगिन पर{' '}
                <span className="text-amber-300 underline decoration-amber-300/60 underline-offset-4">₹150/- का सरप्राइज़ गिफ्ट</span>{' '}
                फ्री!
              </h1>

              <p className="text-emerald-50/90 text-xs sm:text-sm leading-relaxed">
                <strong className="text-amber-200">₹299/-</strong> या उससे अधिक के ऑर्डर पर पाएं{' '}
                <strong className="text-white">₹150/-</strong> का शानदार सरप्राइज़ गिफ्ट — ताज़ा सब्ज़ियाँ, फल और किराना तेज़ डिलीवरी के साथ।
              </p>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <a
                  href="#download-apps"
                  className="bg-amber-400 hover:bg-amber-300 text-[#0a2e22] font-extrabold text-xs sm:text-sm px-4 py-2 rounded-xl shadow-md active:scale-95 transition-all inline-flex items-center gap-1.5"
                >
                  <span>📱</span> ऐप डाउनलोड करें
                </a>
                {user ? (
                  <span className="bg-white/15 border border-white/25 text-white font-bold text-xs px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5">
                    <span>✅</span> वेरिफाइड लॉगिन सक्रिय
                  </span>
                ) : (
                  <Link
                    to="/login"
                    className="bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs sm:text-sm px-4 py-2 rounded-xl active:scale-95 transition-all inline-flex items-center gap-1.5"
                  >
                    <span>🔐</span> लॉगिन करें
                  </Link>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0 self-start md:self-center">
              <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-2xl p-3.5 text-center shadow-xl min-w-[132px]">
                <div className="text-3xl mb-1">🎁</div>
                <div className="text-[10px] uppercase tracking-wider text-amber-200 font-bold">Surprise Gift</div>
                <div className="text-xl font-black text-white leading-tight">₹150/-</div>
                <div className="text-[10px] text-emerald-100/90 mt-0.5 font-medium">₹299+ ऑर्डर पर</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {error && <p className="text-red-600 text-sm mb-4">{error}</p>}

      {!activeCategory && !search && (
        <div className="mb-8">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-extrabold text-lg sm:text-xl text-ink tracking-tight">Shop by Category</h2>
            <span className="text-[11px] font-bold text-forest bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full">
              {categories.length} Categories
            </span>
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 lg:grid-cols-10 gap-3">
            {categories.map((c) => {
              const iconUrl = getCategoryIconUrl(c.name) || c.imageUrl || c.iconUrl
              return (
                <button
                  key={c.id}
                  onClick={() => setActiveCategory(c.id)}
                  className="flex flex-col items-center group w-full"
                >
                  <div className="w-16 h-16 sm:w-20 sm:h-20 mb-1.5 bg-[#f4f6fb] group-hover:bg-slate-100 rounded-2xl flex items-center justify-center text-3xl sm:text-4xl transition-all shadow-sm overflow-hidden group-hover:scale-105">
                    {iconUrl ? (
                      <img src={iconUrl} alt={c.name} className="w-full h-full object-cover" loading="lazy" />
                    ) : (
                      '🛍️'
                    )}
                  </div>
                  <span className="text-[10px] sm:text-xs font-semibold text-center text-ink/80 leading-tight line-clamp-2 px-1">
                    {c.name}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {(activeCategory || search) && (
        <div className="flex items-center gap-3 mb-5">
           <button onClick={() => { setActiveCategory(null); setSearch(''); }} className="text-xs bg-ink/10 hover:bg-ink/20 transition-colors px-3 py-1.5 rounded-full font-bold">← Back</button>
           <h2 className="font-bold text-lg">
             {search ? `Search results for "${search}"` : categories.find(c => c.id === activeCategory)?.name}
           </h2>
        </div>
      )}

      {(!activeCategory && !search) && (
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-extrabold text-lg sm:text-xl text-ink tracking-tight">All Products</h2>
          <span className="text-xs font-semibold text-ink/50">{visibleProducts.length} items</span>
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
        {visibleProducts.map((p) => (
          <ProductCard
            key={p.id}
            product={p}
            defaultCuttingFee={Number(storeSettings?.cuttingCharge ?? 10)}
            onClick={() => openProductDetails(p)}
          />
        ))}
        {loadingProducts && visibleProducts.length === 0 && !error && (
          <p className="col-span-full text-center text-ink/50 text-sm py-10">Loading fresh products...</p>
        )}
        {!loadingProducts && visibleProducts.length === 0 && !error && (
          <p className="col-span-full text-center text-ink/50 text-sm py-10">No products found.</p>
        )}
      </div>

      {/* 📱 DOWNLOAD APP & BECOME A DELIVERY PARTNER SECTION */}
      <section id="download-apps" className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Customer App Download Card */}
        <div className="bg-gradient-to-br from-forest to-emerald-900 text-cream rounded-2xl p-6 shadow-lg flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start gap-4">
            <img src="/logo.png" alt="FreshTokry App" className="w-16 h-16 rounded-2xl bg-white p-1 shadow-md flex-shrink-0 object-contain" />
            <div>
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-mango text-forest px-2.5 py-0.5 rounded-full mb-1.5">
                Customer Mobile App
              </span>
              <h3 className="text-lg sm:text-xl font-bold leading-snug">Order Groceries — Fast Delivery!</h3>
              <p className="text-xs text-cream/80 mt-1">
                Fast checkout, live order tracking &amp; exclusive app-only deals right on your phone.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 mt-5">
            <a
              href={customerApkUrl}
              download="FreshTokry-Customer.apk"
              className="flex-1 min-w-[150px] bg-mango hover:bg-amber-400 text-forest font-extrabold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 shadow-sm active:scale-95 transition-all"
            >
              <span>🤖</span> Download Android APK
            </a>
            <button
              type="button"
              onClick={() => setIosModalApp({
                name: 'FreshTokry Customer App',
                webUrl: 'https://freshtokry.com',
                ipaUrl: customerIosUrl,
                logo: '/logo.png'
              })}
              className="flex-1 min-w-[140px] bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 active:scale-95 transition-all"
            >
              <span>🍎</span> iOS / iPhone App
            </button>
          </div>
        </div>

        {/* Become a Delivery Partner Banner */}
        <div className="bg-gradient-to-br from-orange-500 via-orange-600 to-amber-700 text-white rounded-2xl p-6 shadow-lg flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start gap-4">
            <img src="/partner-logo.png" alt="FreshTokry Partner" className="w-16 h-16 rounded-2xl bg-white p-1 shadow-md flex-shrink-0 object-contain" />
            <div>
              <span className="inline-block text-[10px] font-extrabold uppercase tracking-wider bg-white text-orange-700 px-2.5 py-0.5 rounded-full mb-1.5">
                🛵 Become a Delivery Partner
              </span>
              <h3 className="text-lg sm:text-xl font-bold leading-snug">Earn Weekly &amp; Instant Payouts!</h3>
              <p className="text-xs text-white/90 mt-1">
                Join FreshTokry rider fleet with flexible hours, daily incentives &amp; instant bank withdrawals.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-5">
            <a
              href="https://partner.freshtokry.com"
              target="_blank"
              rel="noreferrer"
              className="w-full sm:w-auto flex-1 bg-white hover:bg-orange-50 text-orange-700 font-extrabold text-xs sm:text-sm py-2.5 px-4 rounded-xl flex items-center justify-center gap-1.5 shadow-sm active:scale-95 transition-all"
            >
              <span>🚀</span> Join / Open Partner App ↗
            </a>
            <a
              href={partnerApkUrl}
              download="FreshTokry-Partner.apk"
              className="flex-1 min-w-[135px] bg-black/25 hover:bg-black/35 border border-white/25 text-white font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <span>🤖</span> Partner APK
            </a>
            <button
              type="button"
              onClick={() => setIosModalApp({
                name: 'FreshTokry Delivery Partner',
                webUrl: 'https://partner.freshtokry.com',
                ipaUrl: partnerIosUrl,
                logo: '/partner-logo.png'
              })}
              className="flex-1 min-w-[120px] bg-black/25 hover:bg-black/35 border border-white/25 text-white font-bold text-xs py-2.5 px-3 rounded-xl flex items-center justify-center gap-1.5 active:scale-95 transition-all"
            >
              <span>🍎</span> Partner iOS
            </button>
          </div>
        </div>
      </section>

      {/* 📧 Official Customer Support Footer */}
      <footer className="mt-6 bg-white rounded-2xl border border-ink/10 p-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-ink/70 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="text-base">🌿</span>
          <span><strong className="text-forest">FreshTokry</strong> — Fresh Vegis &amp; Groceries</span>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span>Need help? Email us:</span>
          <a
            href="mailto:support@freshtokry.com"
            className="font-bold text-forest bg-forest/10 px-3 py-1 rounded-full hover:bg-forest/20 transition-colors"
          >
            ✉️ support@freshtokry.com
          </a>
        </div>
      </footer>

      {/* 🍎 iOS / iPhone Install Modal */}
      {iosModalApp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
          onClick={() => setIosModalApp(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-ink"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img src={iosModalApp.logo} alt={iosModalApp.name} className="w-12 h-12 rounded-full border border-ink/10 object-contain" />
                <div>
                  <h3 className="font-bold text-base leading-tight">{iosModalApp.name}</h3>
                  <p className="text-xs text-ink/60">Install on iPhone / iPad (iOS)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIosModalApp(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 font-bold text-sm"
              >
                ✕
              </button>
            </div>

            <div className="bg-slate-50 border border-ink/10 rounded-xl p-4 space-y-2 text-xs text-ink/80">
              <p className="font-bold text-forest text-sm">Option 1: Instant iPhone App Install (Recommended)</p>
              <p>1. Open <strong>{iosModalApp.webUrl.replace('https://', '')}</strong> in <strong>Safari</strong> on your iPhone.</p>
              <p>2. Tap the <strong>Share (⬆️)</strong> button at the bottom of Safari.</p>
              <p>3. Tap <strong>&ldquo;Add to Home Screen&rdquo;</strong> → <strong>Add</strong>. It installs just like a native iOS app!</p>
            </div>

            <div className="flex flex-col gap-2">
              <a
                href={iosModalApp.webUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full bg-forest text-cream font-bold text-sm py-2.5 rounded-xl text-center hover:opacity-90"
              >
                Open {iosModalApp.webUrl.replace('https://', '')} in Safari ↗
              </a>
              <a
                href={iosModalApp.ipaUrl}
                target="_blank"
                rel="noreferrer"
                className="w-full bg-slate-100 hover:bg-slate-200 text-ink font-semibold text-xs py-2.5 rounded-xl text-center"
              >
                🍎 Download iOS (.ipa) Build / App Store Link ↗
              </a>
            </div>
          </div>
        </div>
      )}

      {/* 🌟 ENHANCED PRODUCT DETAILS MODAL (Safe for Mobile Back button & Full Details) */}
      {selectedProduct && (
        <div 
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4 backdrop-blur-xs transition-opacity" 
          onClick={closeProductDetails}
        >
          <div 
            className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl overflow-hidden shadow-2xl animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[90vh] flex flex-col" 
            onClick={e => e.stopPropagation()}
          >
            {/* Top Navigation Bar with Back & Close */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-ink/10 bg-slate-50 sticky top-0 z-10">
              <button 
                type="button"
                onClick={closeProductDetails}
                data-modal-close="true"
                className="flex items-center gap-1.5 text-xs font-bold text-ink/80 hover:text-ink bg-white px-3 py-1.5 rounded-full border border-ink/15 shadow-2xs"
              >
                <span>←</span> Back
              </button>
              <span className="text-xs font-semibold text-ink/50 uppercase tracking-wider">Product Details</span>
              <button 
                type="button"
                onClick={closeProductDetails}
                data-modal-close="true"
                className="w-7 h-7 rounded-full bg-white hover:bg-slate-200 border border-ink/15 text-xs font-bold flex items-center justify-center text-ink/70"
              >
                ✕
              </button>
            </div>

            {/* Scrollable Content */}
            <div className="overflow-y-auto p-5 space-y-4">
              {/* Product Photo Box with Discount Tag */}
              <div className="relative aspect-square sm:aspect-video max-h-72 bg-slate-50 rounded-2xl flex items-center justify-center p-6 border border-ink/5 overflow-hidden">
                {selectedProduct.imageUrl || selectedProduct.image_url ? (
                  <img 
                    src={selectedProduct.imageUrl || selectedProduct.image_url} 
                    alt={selectedProduct.name} 
                    className="w-full h-full object-contain drop-shadow-sm transition-transform hover:scale-105 duration-300" 
                  />
                ) : (
                  <span className="text-8xl">🛒</span>
                )}
                {selectedProduct.mrp > (selectedProduct.sellingPrice ?? selectedProduct.selling_price) && (
                  <span className="absolute top-3 left-3 bg-forest text-cream text-xs font-bold px-2.5 py-1 rounded-full shadow-sm">
                    {Math.round(100 * (selectedProduct.mrp - (selectedProduct.sellingPrice ?? selectedProduct.selling_price)) / selectedProduct.mrp)}% OFF
                  </span>
                )}
              </div>

              {/* Title & Unit */}
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xl font-bold text-ink leading-tight">{selectedProduct.name}</h2>
                  <span className="bg-mango/20 text-forest text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap">
                    {selectedProduct.unit || '1 pc'}
                  </span>
                </div>
                <p className="text-xs text-ink/50 mt-1 flex items-center gap-2">
                  <span>⚡ Fast 10-Minute Delivery</span>
                  <span>•</span>
                  {selectedProduct.inStock === false ? (
                    <span className="text-red-600 font-bold">❌ Out of Stock</span>
                  ) : (
                    <span className="text-green-700 font-semibold">Fresh Stock</span>
                  )}
                </p>
              </div>

              {/* 🌟 1. SELECT PACK SIZE / WEIGHT (g / kg / pc) */}
              {(() => {
                const baseP = selectedProduct.sellingPrice ?? selectedProduct.selling_price ?? 0
                const baseM = selectedProduct.mrp ?? baseP
                const baseU = selectedProduct.unit || '1 pc'
                let opts = []
                if (selectedProduct.variants && Array.isArray(selectedProduct.variants) && selectedProduct.variants.length > 0) {
                  opts = selectedProduct.variants.map(v => ({ unit: v.unit, price: Number(v.price), mrp: Number(v.mrp || v.price) }))
                } else {
                  const match = (baseU || '').toLowerCase().trim().match(/^([\d\.]+)\s*(g|kg|pc|pack|dozen|l|ml)/i)
                  if (match) {
                    const num = parseFloat(match[1]) || 1
                    const type = match[2].toLowerCase()
                    if (type === 'g' || type === 'kg') {
                      const grams = type === 'kg' ? num * 1000 : num
                      const ppg = baseP / grams
                      const mpg = baseM / grams
                      opts = [
                        { unit: '250 g', price: Math.max(1, Math.round(ppg * 250)), mrp: Math.max(1, Math.round(mpg * 250)) },
                        { unit: '500 g', price: Math.max(1, Math.round(ppg * 500)), mrp: Math.max(1, Math.round(mpg * 500)) },
                        { unit: '1 kg', price: Math.max(1, Math.round(ppg * 1000)), mrp: Math.max(1, Math.round(mpg * 1000)) }
                      ]
                    } else if (type === 'pc') {
                      opts = [
                        { unit: '1 pc', price: baseP, mrp: baseM },
                        { unit: '2 pcs', price: Math.round(baseP * 1.9), mrp: Math.round(baseM * 2) }
                      ]
                    }
                  }
                  if (opts.length === 0) opts = [{ unit: baseU, price: baseP, mrp: baseM }]
                }

                const currentOpt = opts[modalUnitIdx] || opts[0]
                const curPrice = currentOpt.price
                const curMrp = currentOpt.mrp
                const savings = curMrp > curPrice ? curMrp - curPrice : 0

                return (
                  <div className="space-y-4">
                    {/* Unit Options Selector */}
                    <div>
                      <p className="text-xs font-bold text-ink mb-1.5 flex items-center justify-between">
                        <span>Select Size / Quantity (वजन चुनें):</span>
                        <span className="text-[11px] text-forest font-semibold">{currentOpt.unit} selected</span>
                      </p>
                      <div className="grid grid-cols-3 gap-2">
                        {opts.map((o, idx) => (
                          <button
                            key={o.unit}
                            type="button"
                            onClick={() => setModalUnitIdx(idx)}
                            className={`p-2 rounded-xl border text-center transition-all ${
                              modalUnitIdx === idx
                                ? 'bg-forest text-cream border-forest shadow-sm ring-2 ring-forest/30 scale-102 font-bold'
                                : 'bg-slate-50 text-ink border-ink/15 hover:bg-slate-100 font-semibold'
                            }`}
                          >
                            <span className="block text-xs">{o.unit}</span>
                            <span className="block text-[11px] mt-0.5 opacity-90">₹{o.price}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* 🍽️ Food Prep Time & Add-ons */}
                    {selectedProduct.isFoodItem && (
                      <div className="bg-orange-50/80 p-3 rounded-2xl border border-orange-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-orange-950">🍽️ Kitchen / Restaurant Item</p>
                          {selectedProduct.prepTimeMins && (
                            <span className="text-[10px] font-bold bg-white text-orange-800 border border-orange-300 px-2 py-0.5 rounded-full">
                              ⏱️ Prep ~{selectedProduct.prepTimeMins} mins
                            </span>
                          )}
                        </div>
                        {Array.isArray(selectedProduct.addons) && selectedProduct.addons.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {selectedProduct.addons.map((ad) => {
                              const picked = modalAddons.some((m) => m.name === ad.name)
                              return (
                                <button
                                  key={ad.name}
                                  type="button"
                                  onClick={() => setModalAddons((prev) =>
                                    picked ? prev.filter((m) => m.name !== ad.name) : [...prev, ad]
                                  )}
                                  className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-all ${
                                    picked ? 'bg-orange-600 text-white border-orange-600' : 'bg-white text-ink border-orange-200'
                                  }`}
                                >
                                  {picked ? '✓ ' : '+ '}{ad.name} {ad.price > 0 ? `(+₹${ad.price})` : ''}
                                </button>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 🌟 2. ON-DEMAND CUSTOM VEGETABLE CUTTING OPTION */}
                    {(selectedProduct.allowCutting || selectedProduct.categoryId === 'veg' || selectedProduct.name?.toLowerCase().match(/bhindi|palak|tamatar|aloo|pyaaz|gajar|matar|lauki|kheera|gobhi|shimla|paneer|onion|potato|tomato|vegetable|sabzi/)) && (
                      <div className="bg-emerald-50/70 p-3 rounded-2xl border border-emerald-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <p className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                            <span>🔪</span> On-Demand Custom Vegetable Cutting
                          </p>
                          <span className="text-[10px] font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-full border border-emerald-300">
                            {selectedProduct.cuttingPrice !== undefined && selectedProduct.cuttingPrice !== null && !isNaN(Number(selectedProduct.cuttingPrice))
                              ? (Number(selectedProduct.cuttingPrice) === 0 ? 'FREE Prep' : `+₹${selectedProduct.cuttingPrice} Prep Fee`)
                              : (Number(storeSettings?.cuttingCharge ?? 10) === 0 ? 'FREE Prep' : `+₹${Number(storeSettings?.cuttingCharge ?? 10)} Prep Fee`)}
                          </span>
                        </div>
                        <p className="text-[10px] text-emerald-900/70">
                          Aapki pasand ke anusaar taaza kaat kar hygiene pack kiya jayega:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1">
                          {[
                            { label: 'Whole (No Cut)', sub: 'बिना कटी' },
                            { label: 'Chopped', sub: 'बारीक कटी' },
                            { label: 'Sliced', sub: 'गोल स्लाइस' },
                            { label: 'Diced', sub: 'क्यूब्स' },
                            { label: 'Peeled', sub: 'छिला हुआ' }
                          ].map(cut => (
                            <button
                              key={cut.label}
                              type="button"
                              onClick={() => setModalCuttingPref(cut.label)}
                              className={`p-1.5 rounded-lg border text-left transition-all ${
                                modalCuttingPref === cut.label
                                  ? 'bg-emerald-700 text-white border-emerald-700 shadow-2xs font-bold'
                                  : 'bg-white text-ink/80 border-emerald-200 hover:bg-emerald-100/50'
                              }`}
                            >
                              <span className="block text-xs leading-none">{cut.label}</span>
                              <span className="block text-[9px] mt-0.5 opacity-80">{cut.sub}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Price & Add to Cart Action */}
                    <div className="bg-slate-50 p-4 rounded-2xl border border-ink/10 flex items-center justify-between">
                      <div>
                        <p className="text-[10px] text-ink/50 font-bold uppercase tracking-wider">
                          Special Price ({currentOpt.unit})
                        </p>
                        <div className="flex items-baseline gap-2 mt-0.5">
                          <span className="font-extrabold text-2xl text-ink">
                            ₹{curPrice}
                          </span>
                          {savings > 0 && (
                            <span className="text-sm text-ink/40 line-through">
                              ₹{curMrp}
                            </span>
                          )}
                        </div>
                        {savings > 0 && (
                          <p className="text-[11px] text-green-700 font-bold mt-0.5">
                            You save ₹{savings}
                          </p>
                        )}
                      </div>
                      
                      <ProductModalAddButton 
                        product={selectedProduct} 
                        selectedUnit={currentOpt.unit} 
                        selectedPrice={curPrice + modalAddons.reduce((s, a) => s + Number(a.price || 0), 0)}
                        cuttingPreference={modalAddons.length > 0 ? `Add-ons: ${modalAddons.map(a => a.name).join(', ')}` : modalCuttingPref}
                        cuttingFee={modalAddons.length > 0 ? 0 : (selectedProduct.cuttingPrice !== undefined && selectedProduct.cuttingPrice !== null && !isNaN(Number(selectedProduct.cuttingPrice)) ? Math.max(0, Number(selectedProduct.cuttingPrice)) : Number(storeSettings?.cuttingCharge ?? 10))}
                      />
                    </div>
                  </div>
                )
              })()}

              {/* Trust Badges */}
              <div className="grid grid-cols-3 gap-2 py-2 border-y border-ink/10 text-center">
                <div className="p-2 bg-slate-50/60 rounded-xl">
                  <span className="text-lg block">🌿</span>
                  <span className="text-[10px] font-bold text-ink/80 block mt-0.5">100% Fresh</span>
                </div>
                <div className="p-2 bg-slate-50/60 rounded-xl">
                  <span className="text-lg block">⚡</span>
                  <span className="text-[10px] font-bold text-ink/80 block mt-0.5">Fast Delivery</span>
                </div>
                <div className="p-2 bg-slate-50/60 rounded-xl">
                  <span className="text-lg block">🛡️</span>
                  <span className="text-[10px] font-bold text-ink/80 block mt-0.5">Quality Assured</span>
                </div>
              </div>

              {/* Product Description */}
              {selectedProduct.description ? (
                <div>
                  <h3 className="font-bold text-sm mb-1.5 text-ink">Product Details &amp; Specifications</h3>
                  <p className="text-xs sm:text-sm text-ink/70 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-ink/5 whitespace-pre-line">
                    {selectedProduct.description}
                  </p>
                </div>
              ) : (
                <div className="text-xs text-ink/50 bg-slate-50 p-3 rounded-xl">
                  High quality, farm-fresh {selectedProduct.name} carefully packed and delivered straight to your doorstep within minutes.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function ProductModalAddButton({ product, selectedUnit, selectedPrice, cuttingPreference, cuttingFee = 10 }) {
  const { items, addItem, decrementItem } = useCart()
  if (product.inStock === false) {
    return (
      <button
        disabled
        className="text-sm font-bold bg-red-100 text-red-700 border border-red-200 rounded-xl px-5 py-3 cursor-not-allowed"
      >
        OUT OF STOCK
      </button>
    )
  }
  const inCart = items.find((i) => 
    i.product_id === product.id && 
    i.unit === selectedUnit && 
    (cuttingPreference ? (i.cuttingPreference === cuttingPreference || (!i.cuttingPreference && cuttingPreference === 'Whole (No Cut)')) : true)
  )
  
  if (!inCart) {
    return (
      <button
        onClick={() => addItem(product, selectedUnit, selectedPrice, cuttingPreference, cuttingFee)}
        className="text-sm font-bold bg-forest text-cream rounded-xl px-6 py-3 hover:opacity-90 active:scale-95 transition-all shadow-sm"
      >
        ADD TO CART
      </button>
    )
  }

  return (
    <div className="flex items-center gap-3 bg-forest text-cream rounded-xl px-4 py-2 shadow-sm">
      <button 
        onClick={() => decrementItem(product, selectedUnit, cuttingPreference)} 
        className="w-7 h-7 font-bold text-xl flex items-center justify-center hover:bg-white/20 rounded-lg active:scale-90"
      >
        -
      </button>
      <span className="text-base w-6 text-center font-bold">{inCart.quantity}</span>
      <button 
        onClick={() => addItem(product, selectedUnit, selectedPrice, cuttingPreference, cuttingFee)} 
        className="w-7 h-7 font-bold text-xl flex items-center justify-center hover:bg-white/20 rounded-lg active:scale-90"
      >
        +
      </button>
    </div>
  )
}
