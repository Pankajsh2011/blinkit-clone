import React, { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { onOrdersSnapshot, onPartnersSnapshot, getStoreSettings } from '../lib/api.js'

export default function AccountsCRM() {
  const [orders, setOrders] = useState([])
  const [partners, setPartners] = useState([])
  const [storeSettings, setStoreSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [timeFilter, setTimeFilter] = useState('7d') // 'today' | '7d' | '30d' | 'all'
  const [activeTab, setActiveTab] = useState('overview') // 'overview' | 'partners' | 'ledger'
  const [marginPercent, setMarginPercent] = useState(22) // default gross margin % on groceries

  useEffect(() => {
    const unsubOrders = onOrdersSnapshot((data) => {
      setOrders(data)
      setLoading(false)
    })
    const unsubPartners = onPartnersSnapshot((data) => {
      setPartners(data)
    })
    getStoreSettings().then(setStoreSettings).catch(() => {})

    return () => {
      unsubOrders()
      unsubPartners()
    }
  }, [])

  const riderBasePay = storeSettings?.riderBasePayout || 40

  // Filter orders by time window
  const filteredOrders = useMemo(() => {
    const now = new Date()
    return orders.filter((o) => {
      const orderDate = o.createdAt?.toDate ? o.createdAt.toDate() : new Date(o.createdAt || Date.now())
      const diffMs = now - orderDate
      const diffDays = diffMs / (1000 * 60 * 60 * 24)

      if (timeFilter === 'today') {
        return orderDate.toDateString() === now.toDateString()
      }
      if (timeFilter === '7d') {
        return diffDays <= 7
      }
      if (timeFilter === '30d') {
        return diffDays <= 30
      }
      return true
    })
  }, [orders, timeFilter])

  // Delivered & valid orders
  const deliveredOrders = useMemo(() => {
    return filteredOrders.filter(
      (o) => o.status === 'DELIVERED' || o.orderStatus === 'DELIVERED'
    )
  }, [filteredOrders])

  // Financial aggregates
  const stats = useMemo(() => {
    const totalOrders = filteredOrders.length
    const deliveredCount = deliveredOrders.length
    const cancelledCount = filteredOrders.filter((o) => o.status === 'CANCELLED').length
    const pendingCount = totalOrders - deliveredCount - cancelledCount

    const grossSales = deliveredOrders.reduce((sum, o) => sum + (Number(o.grandTotal) || 0), 0)
    const totalRiderPayouts = deliveredCount * riderBasePay
    const totalTips = deliveredOrders.reduce((sum, o) => sum + (Number(o.tip) || 0), 0)

    // Estimate: margin on sales + delivery fee - rider payouts
    const grossMarginFromSales = grossSales * (marginPercent / 100)
    const deliveryFeesCollected = deliveredOrders.reduce((sum, o) => sum + (Number(o.deliveryFee) || 0), 0)
    const netCompanyProfit = Math.max(0, grossMarginFromSales + deliveryFeesCollected - totalRiderPayouts)

    const aov = deliveredCount > 0 ? grossSales / deliveredCount : 0

    // Security deposit collected (₹500 initial KYC + weekly deductions)
    const kycPartners = partners.filter((p) => p.kyc?.feePaid || p.status === 'AVAILABLE' || p.status === 'ON_DELIVERY')
    const totalSecurityDeposit = partners.reduce((sum, p) => {
      if (!p.kyc?.feePaid && p.status !== 'AVAILABLE' && p.status !== 'ON_DELIVERY') return sum
      const initial = Number(p.kyc?.securityDepositPaid || (p.kyc?.feePaid ? 500 : 0))
      const weekly = Number(p.kyc?.securityDeductions?.deductedAmount || 0)
      return sum + initial + weekly
    }, 0)

    return {
      totalOrders,
      deliveredCount,
      cancelledCount,
      pendingCount,
      grossSales,
      totalRiderPayouts,
      totalTips,
      netCompanyProfit,
      aov,
      kycPartnersCount: kycPartners.length,
      totalSecurityDeposit,
    }
  }, [filteredOrders, deliveredOrders, partners, riderBasePay, marginPercent])

  // Daily grouping for Trends & Ledger
  const dailyTrends = useMemo(() => {
    const groups = {}
    const daysCount = timeFilter === 'today' ? 1 : timeFilter === '7d' ? 7 : timeFilter === '30d' ? 30 : 14

    // Initialize days
    const now = new Date()
    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now)
      d.setDate(d.getDate() - i)
      const key = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })
      groups[key] = {
        dateStr: key,
        rawDate: d,
        sales: 0,
        orders: 0,
        payouts: 0,
        profit: 0,
      }
    }

    deliveredOrders.forEach((o) => {
      const d = o.createdAt?.toDate ? o.createdAt.toDate() : new Date(o.createdAt || Date.now())
      const key = d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })
      if (!groups[key]) {
        groups[key] = { dateStr: key, rawDate: d, sales: 0, orders: 0, payouts: 0, profit: 0 }
      }
      const amt = Number(o.grandTotal) || 0
      groups[key].sales += amt
      groups[key].orders += 1
      groups[key].payouts += riderBasePay
      groups[key].profit += (amt * (marginPercent / 100)) + (Number(o.deliveryFee) || 0) - riderBasePay
    })

    return Object.values(groups)
  }, [deliveredOrders, timeFilter, riderBasePay, marginPercent])

  // Max values for SVG scaling
  const maxSales = useMemo(() => {
    const max = Math.max(...dailyTrends.map((d) => d.sales), 100)
    return max * 1.15
  }, [dailyTrends])

  // Partner growth & performance metrics
  const partnerPerformance = useMemo(() => {
    const map = {}
    partners.forEach((p) => {
      map[p.id] = {
        id: p.id,
        name: p.name || 'Partner',
        phone: p.phone || '—',
        vehicle: p.vehicleType || 'Bike',
        status: p.status || 'OFFLINE',
        ordersDelivered: 0,
        totalEarnings: 0,
        depositPaid: p.kyc?.feePaid ? (Number(p.kyc?.securityDepositPaid || 500) + Number(p.kyc?.securityDeductions?.deductedAmount || 0)) : 0,
        weeklyDeducted: Number(p.kyc?.securityDeductions?.deductedAmount || 0),
        remainingDeduction: p.kyc?.feePaid ? Math.max(0, Number(p.kyc?.securityDeductions?.remainingAmount ?? (1000 - Number(p.kyc?.securityDeductions?.deductedAmount || 0)))) : 1500,
      }
    })

    deliveredOrders.forEach((o) => {
      if (o.deliveryPartnerId && map[o.deliveryPartnerId]) {
        map[o.deliveryPartnerId].ordersDelivered += 1
        map[o.deliveryPartnerId].totalEarnings += riderBasePay + (Number(o.tip) || 0)
      }
    })

    return Object.values(map).sort((a, b) => b.ordersDelivered - a.ordersDelivered)
  }, [partners, deliveredOrders, riderBasePay])

  // Export CSV
  function exportAccountsCSV() {
    let csv = 'Date,DeliveredOrders,GrossSales_INR,RiderPayouts_INR,NetProfit_INR\n'
    dailyTrends.forEach((row) => {
      csv += `"${row.dateStr}",${row.orders},${row.sales.toFixed(2)},${row.payouts.toFixed(2)},${row.profit.toFixed(2)}\n`
    })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `FreshTokry_Financial_CRM_${timeFilter}_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  if (loading) {
    return <div className="text-center py-16 text-ink/50 font-bold">📊 Loading Accounts CRM & Growth Analytics...</div>
  }

  return (
    <div className="space-y-5 font-sans pb-12">
      {/* Top Header & Range Switcher */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 bg-white p-4 rounded-2xl border border-ink/10 shadow-sm">
        <div>
          <h2 className="text-xl font-bold font-display text-ink flex items-center gap-2">
            <span>📊</span> Accounts CRM & Business Growth Hub
          </h2>
          <p className="text-xs text-ink/60 mt-0.5">
            Real-time tracking of company revenue, net profit margins, partner payouts & fleet expansion.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Time Filter Pills */}
          <div className="bg-slate-100 p-1 rounded-xl flex gap-1 border border-ink/10 text-xs font-bold">
            <button
              onClick={() => setTimeFilter('today')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                timeFilter === 'today' ? 'bg-forest text-cream shadow-xs' : 'text-ink/70 hover:text-ink'
              }`}
            >
              Today
            </button>
            <button
              onClick={() => setTimeFilter('7d')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                timeFilter === '7d' ? 'bg-forest text-cream shadow-xs' : 'text-ink/70 hover:text-ink'
              }`}
            >
              7 Days
            </button>
            <button
              onClick={() => setTimeFilter('30d')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                timeFilter === '30d' ? 'bg-forest text-cream shadow-xs' : 'text-ink/70 hover:text-ink'
              }`}
            >
              30 Days
            </button>
            <button
              onClick={() => setTimeFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                timeFilter === 'all' ? 'bg-forest text-cream shadow-xs' : 'text-ink/70 hover:text-ink'
              }`}
            >
              All Time
            </button>
          </div>

          <button
            onClick={exportAccountsCSV}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
            title="Download CSV report for accounting"
          >
            <span>📥</span> Export CSV
          </button>
        </div>
      </div>

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Card 1: Gross Sales */}
        <div className="bg-gradient-to-br from-emerald-500 to-forest text-cream p-4 rounded-2xl shadow-sm space-y-1">
          <p className="text-[10px] text-cream/75 uppercase tracking-wider font-bold">Total Gross Sales (GMV)</p>
          <p className="text-2xl font-black font-display">₹{stats.grossSales.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</p>
          <p className="text-[11px] text-cream/80">From {stats.deliveredCount} delivered orders</p>
        </div>

        {/* Card 2: Company Net Profit */}
        <div className="bg-white border-2 border-emerald-400 p-4 rounded-2xl shadow-sm space-y-1">
          <div className="flex justify-between items-center">
            <p className="text-[10px] text-emerald-800 uppercase tracking-wider font-bold">Company Net Profit</p>
            <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-1.5 py-0.5 rounded">
              ~{marginPercent}% Margin
            </span>
          </div>
          <p className="text-2xl font-black font-display text-emerald-700">
            ₹{stats.netCompanyProfit.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-[11px] text-ink/60">After dark store & rider costs</p>
        </div>

        {/* Card 3: Partner Payouts */}
        <div className="bg-white border border-amber-300 p-4 rounded-2xl shadow-sm space-y-1">
          <p className="text-[10px] text-amber-800 uppercase tracking-wider font-bold">Rider Fleet Payouts</p>
          <p className="text-2xl font-black font-display text-amber-700">
            ₹{stats.totalRiderPayouts.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <div className="flex justify-between items-center text-[11px] text-ink/60">
            <span>Base ₹{riderBasePay}/order + tips</span>
            <Link to="/settlements" className="text-amber-800 font-bold underline hover:text-amber-900">
              Settle Bank/UPI →
            </Link>
          </div>
        </div>

        {/* Card 4: Security Deposits & Fleet */}
        <div className="bg-white border border-blue-300 p-4 rounded-2xl shadow-sm space-y-1">
          <div className="flex justify-between items-center">
            <p className="text-[10px] text-blue-800 uppercase tracking-wider font-bold">Security Deposits</p>
            <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded">₹1,500/kit</span>
          </div>
          <p className="text-2xl font-black font-display text-blue-700">
            ₹{stats.totalSecurityDeposit.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
          </p>
          <p className="text-[11px] text-ink/60">{partners.length} total riders enrolled</p>
        </div>
      </div>

      {/* Secondary Metrics Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2 bg-slate-100 p-2.5 rounded-xl border border-ink/10 text-xs">
        <div className="text-center p-1.5 bg-white rounded-lg border border-ink/5">
          <span className="text-ink/50 text-[10px] uppercase font-bold block">Avg Order Value (AOV)</span>
          <span className="font-extrabold text-ink text-sm">₹{stats.aov.toFixed(1)}</span>
        </div>
        <div className="text-center p-1.5 bg-white rounded-lg border border-ink/5">
          <span className="text-ink/50 text-[10px] uppercase font-bold block">Delivery Success Rate</span>
          <span className="font-extrabold text-emerald-700 text-sm">
            {stats.totalOrders > 0 ? ((stats.deliveredCount / stats.totalOrders) * 100).toFixed(1) : 100}%
          </span>
        </div>
        <div className="text-center p-1.5 bg-white rounded-lg border border-ink/5">
          <span className="text-ink/50 text-[10px] uppercase font-bold block">Cancelled / Lost</span>
          <span className="font-extrabold text-red-600 text-sm">{stats.cancelledCount} orders</span>
        </div>
        <div className="text-center p-1.5 bg-white rounded-lg border border-ink/5">
          <span className="text-ink/50 text-[10px] uppercase font-bold block">Active Online Fleet</span>
          <span className="font-extrabold text-forest text-sm">
            {partners.filter((p) => p.status === 'AVAILABLE' || p.status === 'ON_DELIVERY').length} Online
          </span>
        </div>
      </div>

      {/* Graphical Trends Section */}
      <div className="bg-white p-5 rounded-2xl border border-ink/10 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div>
            <h3 className="font-bold text-ink text-base flex items-center gap-2">
              <span>📈</span> Sales & Profit Growth Curve ({timeFilter.toUpperCase()})
            </h3>
            <p className="text-xs text-ink/50">Daily distribution of revenue vs net earnings</p>
          </div>
          <div className="flex items-center gap-4 text-xs font-bold">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-forest" />
              <span className="text-ink/70">Gross Sales</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-400" />
              <span className="text-ink/70">Net Profit</span>
            </div>
          </div>
        </div>

        {/* Responsive SVG Bar Chart */}
        <div className="w-full h-56 bg-slate-50 rounded-xl p-3 border border-ink/5 flex items-end gap-2 overflow-x-auto">
          {dailyTrends.map((d, idx) => {
            const salesHeight = Math.min(100, Math.max(8, (d.sales / maxSales) * 100))
            const profitHeight = Math.min(100, Math.max(4, (d.profit / maxSales) * 100))

            return (
              <div key={idx} className="flex-1 min-w-[32px] flex flex-col items-center justify-end h-full group relative">
                {/* Tooltip on hover */}
                <div className="absolute -top-14 bg-slate-900 text-white text-[10px] px-2 py-1 rounded shadow-md pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity z-10 whitespace-nowrap">
                  <p className="font-bold">{d.dateStr}</p>
                  <p>Sales: ₹{d.sales.toFixed(0)}</p>
                  <p className="text-amber-300">Profit: ₹{d.profit.toFixed(0)}</p>
                </div>

                <div className="w-full flex items-end justify-center gap-1 h-44">
                  {/* Sales Bar */}
                  <div
                    style={{ height: `${salesHeight}%` }}
                    className="w-1/2 max-w-[18px] bg-forest hover:bg-forest-light rounded-t-sm transition-all"
                  />
                  {/* Profit Bar */}
                  <div
                    style={{ height: `${profitHeight}%` }}
                    className="w-1/2 max-w-[18px] bg-amber-400 hover:bg-amber-500 rounded-t-sm transition-all"
                  />
                </div>
                <span className="text-[9px] text-ink/50 mt-1 font-mono truncate max-w-full">{d.dateStr}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Tabs Switcher for Detailed Views */}
      <div className="flex gap-2 border-b border-ink/10 pb-2">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'overview' ? 'bg-forest text-cream shadow-xs' : 'bg-white text-ink/70 hover:bg-slate-100'
          }`}
        >
          Daily Ledger Table 📅
        </button>
        <button
          onClick={() => setActiveTab('partners')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            activeTab === 'partners' ? 'bg-forest text-cream shadow-xs' : 'bg-white text-ink/70 hover:bg-slate-100'
          }`}
        >
          Partner Growth & Earnings 🚴 ({partnerPerformance.length})
        </button>
      </div>

      {/* TAB 1: Detailed Daily Financial Ledger */}
      {activeTab === 'overview' && (
        <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-sm">
          <div className="p-3.5 bg-slate-50 border-b border-ink/10 flex justify-between items-center">
            <h4 className="text-xs font-bold text-ink uppercase tracking-wide">Daily Accounting Breakdown</h4>
            <span className="text-[11px] text-ink/50 font-medium">Automatic reconciliation from delivered orders</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-ink/5 text-ink/70 uppercase text-[10px] font-bold">
                <tr>
                  <th className="p-3">Date / Day</th>
                  <th className="p-3 text-center">Delivered Orders</th>
                  <th className="p-3 text-right">Gross Sales</th>
                  <th className="p-3 text-right">Rider Payouts</th>
                  <th className="p-3 text-right">Company Net Profit</th>
                  <th className="p-3 text-center">Profit Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5 font-medium">
                {dailyTrends.slice().reverse().map((row, idx) => {
                  const marginPct = row.sales > 0 ? ((row.profit / row.sales) * 100).toFixed(1) : 0
                  return (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="p-3 font-bold text-ink">{row.dateStr}</td>
                      <td className="p-3 text-center">
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full font-bold">
                          {row.orders} orders
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold text-forest">₹{row.sales.toFixed(2)}</td>
                      <td className="p-3 text-right text-amber-700">₹{row.payouts.toFixed(2)}</td>
                      <td className="p-3 text-right font-black text-emerald-700">₹{row.profit.toFixed(2)}</td>
                      <td className="p-3 text-center">
                        <span className="text-[11px] font-bold text-ink/70">{marginPct}%</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: Partner Performance & Growth Leaderboard */}
      {activeTab === 'partners' && (
        <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-sm">
          <div className="p-3.5 bg-slate-50 border-b border-ink/10 flex justify-between items-center">
            <h4 className="text-xs font-bold text-ink uppercase tracking-wide">Partner Fleet Leaderboard & Security Deposit Status</h4>
            <span className="text-[11px] text-ink/50 font-medium">Updated per delivery trip</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-ink/5 text-ink/70 uppercase text-[10px] font-bold">
                <tr>
                  <th className="p-3">Partner Name & Contact</th>
                  <th className="p-3">Vehicle</th>
                  <th className="p-3">Duty Status</th>
                  <th className="p-3 text-center">Orders Delivered</th>
                  <th className="p-3 text-right">Total Earnings</th>
                  <th className="p-3 text-center">Deposit (₹1500 Kit)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {partnerPerformance.map((p, idx) => (
                  <tr key={p.id || idx} className="hover:bg-slate-50 transition-colors">
                    <td className="p-3">
                      <p className="font-bold text-ink">{p.name}</p>
                      <p className="text-[11px] text-ink/50 font-mono">{p.phone}</p>
                    </td>
                    <td className="p-3 font-medium text-ink/70 capitalize">{p.vehicle}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          p.status === 'AVAILABLE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : p.status === 'ON_DELIVERY'
                            ? 'bg-purple-100 text-purple-800'
                            : p.status === 'BLOCKED'
                            ? 'bg-red-200 text-red-900 border border-red-300'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold text-ink">{p.ordersDelivered}</td>
                    <td className="p-3 text-right font-extrabold text-forest">₹{p.totalEarnings.toFixed(2)}</td>
                    <td className="p-3 text-center">
                      {p.depositPaid >= 1500 ? (
                        <span className="bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded text-[10px] font-bold">
                          ✓ ₹1,500 Full Paid
                        </span>
                      ) : p.depositPaid > 0 ? (
                        <span className="bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-bold">
                          ₹{p.depositPaid}/₹1,500 (₹{p.remainingDeduction} rem in wks)
                        </span>
                      ) : (
                        <span className="text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded text-[10px] font-semibold">
                          Pending
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
