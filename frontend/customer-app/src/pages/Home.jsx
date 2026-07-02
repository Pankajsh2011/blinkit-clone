import React, { useEffect, useState } from 'react'
import { api } from '../lib/api.js'
import ProductCard from '../components/ProductCard.jsx'

export default function Home() {
  const [categories, setCategories] = useState([])
  const [activeCategory, setActiveCategory] = useState(null)
  const [products, setProducts] = useState([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState(null)

  useEffect(() => {
    api.categories().then(setCategories).catch((e) => setError(e.message))
  }, [])

  useEffect(() => {
    api.products(activeCategory, search).then(setProducts).catch((e) => setError(e.message))
  }, [activeCategory, search])

  return (
    <div>
      <div className="bg-forest rounded-xl2 p-6 mb-6 text-cream">
        <h1 className="text-2xl font-bold mb-1">Groceries at your door in 12 minutes</h1>
        <p className="text-cream/70 text-sm mb-4">Fresh produce, dairy, snacks &amp; more from your nearest dark store.</p>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search for atta, milk, chips..."
          className="w-full rounded-lg px-4 py-2.5 text-ink text-sm outline-none"
        />
      </div>

      {error && <p className="text-red-600 text-sm mb-4">{error} — is the API gateway running on :8000?</p>}

      <div className="flex gap-2 overflow-x-auto pb-2 mb-4">
        <button
          onClick={() => setActiveCategory(null)}
          className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border ${!activeCategory ? 'bg-forest text-cream border-forest' : 'border-ink/20 text-ink/70'}`}
        >
          All
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setActiveCategory(c.id)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap border ${activeCategory === c.id ? 'bg-forest text-cream border-forest' : 'border-ink/20 text-ink/70'}`}
          >
            {c.name}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {products.map((p) => <ProductCard key={p.id} product={p} />)}
        {products.length === 0 && !error && (
          <p className="col-span-full text-center text-ink/50 text-sm py-10">No products yet — add some via the admin dashboard.</p>
        )}
      </div>
    </div>
  )
}
