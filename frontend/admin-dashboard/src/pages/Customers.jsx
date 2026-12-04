import React, { useEffect, useState } from 'react'
import { getUsers, deleteCustomerUser, pushWalletVoucher } from '../lib/api.js'
import CustomerSettlementModal from '../components/CustomerSettlementModal.jsx'

export default function Customers() {
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  // Voucher modal
  const [voucherUser, setVoucherUser] = useState(null)
  const [voucherAmount, setVoucherAmount] = useState('')
  const [voucherReason, setVoucherReason] = useState('')
  const [settleCustomer, setSettleCustomer] = useState(null)

  // Bulk WhatsApp Campaign State
  const [showBroadcast, setShowBroadcast] = useState(false)
  const [broadcastMsg, setBroadcastMsg] = useState(
    'Hello {name}! 🧺 FreshTokry par aaj special offers chal rahe hain. Abhi order karein aur paayein Fast Delivery: https://freshtokry.com'
  )
  const [selectedUserIds, setSelectedUserIds] = useState([])
  
  // Queue Sender State (Interactive One-by-One bulk sender to bypass popup blockers)
  const [queueIndex, setQueueIndex] = useState(null)
  const [queueList, setQueueList] = useState([])

  async function load() {
    try {
      const data = await getUsers()
      setUsers(data)
      // Pre-select all users with phone numbers
      const withPhone = data.filter(u => u.phone && u.phone.replace(/[^0-9]/g, '').length >= 10).map(u => u.id)
      setSelectedUserIds(withPhone)
    } catch (e) { setError(e.message) }
    finally { setLoading(false) }
  }

  useEffect(() => { load() }, [])

  // Delete Customer
  async function handleDeleteCustomer(u) {
    const confirmName = u.name || u.email || 'this customer'
    if (!window.confirm(`⚠️ Kya aap sach me customer "${confirmName}" ko delete karna chahte hain? Ye wapas nahi aayega.`)) {
      return
    }
    try {
      await deleteCustomerUser(u.id)
      setUsers(prev => prev.filter(item => item.id !== u.id))
      setSelectedUserIds(prev => prev.filter(id => id !== u.id))
      alert(`Customer "${confirmName}" successfully delete ho gaya!`)
    } catch (err) {
      alert('Delete karne me error aaya: ' + err.message)
    }
  }

  // Voucher
  async function handleSendVoucher() {
    if (!voucherUser || !voucherAmount) return
    try {
      await pushWalletVoucher(voucherUser.id, Number(voucherAmount), voucherReason || 'Admin Voucher')
      alert(`₹${voucherAmount} ka voucher successfully bhej diya gaya!`)
      setVoucherUser(null)
      setVoucherAmount('')
      setVoucherReason('')
    } catch (e) { alert(e.message) }
  }

  // Format Phone for WhatsApp
  function formatPhone(phoneStr) {
    if (!phoneStr) return ''
    const clean = phoneStr.replace(/[^0-9]/g, '')
    if (clean.length === 10) return '91' + clean
    if (clean.length > 10 && clean.startsWith('91')) return clean
    return clean
  }

  function handleSingleWhatsApp(u) {
    const phone = formatPhone(u.phone)
    if (!phone) { alert('Valid phone number nahi hai!'); return }
    const personalized = broadcastMsg.replace(/\{name\}/g, u.name || 'Customer')
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(personalized)}`
    window.open(url, '_blank')
  }

  // Toggle Selection
  function toggleSelectAll() {
    const eligibleIds = users.filter(u => formatPhone(u.phone).length >= 10).map(u => u.id)
    if (selectedUserIds.length === eligibleIds.length) {
      setSelectedUserIds([])
    } else {
      setSelectedUserIds(eligibleIds)
    }
  }

  function toggleUserSelection(id) {
    setSelectedUserIds(prev => 
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    )
  }

  // Start Bulk WhatsApp Queue
  function startBulkQueue() {
    if (!broadcastMsg.trim()) { alert('Kripya koi message likhein!'); return }
    const targets = users.filter(u => selectedUserIds.includes(u.id) && formatPhone(u.phone).length >= 10)
    if (targets.length === 0) { alert('Kam se kam 1 customer select karein jiska phone number ho!'); return }
    
    setQueueList(targets)
    setQueueIndex(0)
    // Open the first one right away
    sendCurrentQueueItem(targets, 0)
  }

  function sendCurrentQueueItem(list, idx) {
    const target = list[idx]
    if (!target) return
    const phone = formatPhone(target.phone)
    const personalized = broadcastMsg.replace(/\{name\}/g, target.name || 'Customer')
    const url = `https://wa.me/${phone}?text=${encodeURIComponent(personalized)}`
    window.open(url, '_blank')
  }

  function handleNextQueue() {
    const nextIdx = queueIndex + 1
    if (nextIdx < queueList.length) {
      setQueueIndex(nextIdx)
      sendCurrentQueueItem(queueList, nextIdx)
    } else {
      alert('🎉 Bulk WhatsApp Campaign complete ho gaya! Sabhi selected customers ko message bhej diya gaya.')
      setQueueIndex(null)
      setQueueList([])
    }
  }

  function handleCancelQueue() {
    setQueueIndex(null)
    setQueueList([])
  }

  // Copy All Numbers
  function copyAllNumbers() {
    const targets = users.filter(u => selectedUserIds.includes(u.id) && formatPhone(u.phone).length >= 10)
    const numbers = targets.map(u => formatPhone(u.phone)).join(', ')
    if (!numbers) { alert('Koi valid numbers nahi mile'); return }
    navigator.clipboard.writeText(numbers)
    alert(`✅ ${targets.length} Phone numbers clipboard par copy ho gaye! Aap WhatsApp Web / Group me paste kar sakte hain.`)
  }

  // Export CSV for WhatsApp Broadcast
  function exportCSV() {
    const targets = users.filter(u => selectedUserIds.includes(u.id) && formatPhone(u.phone).length >= 10)
    if (targets.length === 0) { alert('Koi customers select nahi hain'); return }
    let csv = 'Name,MobileNumber,Email\n'
    targets.forEach(u => {
      csv += `"${(u.name || 'Customer').replace(/"/g, '""')}","${formatPhone(u.phone)}","${u.email || ''}"\n`
    })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `FreshTokry_Customers_${new Date().toISOString().slice(0, 10)}.csv`
    link.click()
  }

  const filtered = users.filter(u => {
    if (!search) return true
    const s = search.toLowerCase()
    return (u.name || '').toLowerCase().includes(s) ||
           (u.email || '').toLowerCase().includes(s) ||
           (u.phone || '').includes(s)
  })

  const eligiblePhoneCount = users.filter(u => formatPhone(u.phone).length >= 10).length

  if (loading) return <div className="text-center py-10 text-ink/50">Loading customers...</div>

  return (
    <div className="space-y-4">
      {/* Top Stats Summary */}
      <div className="grid grid-cols-4 gap-3">
        <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm">
          <p className="text-xs text-ink/50 font-bold uppercase">Total Customers</p>
          <p className="text-xl font-bold text-ink mt-0.5">{users.length}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-green-200 shadow-sm">
          <p className="text-xs text-green-700 font-bold uppercase">With Mobile (WhatsApp)</p>
          <p className="text-xl font-bold text-green-700 mt-0.5">{eligiblePhoneCount}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-blue-200 shadow-sm">
          <p className="text-xs text-blue-700 font-bold uppercase">With Addresses</p>
          <p className="text-xl font-bold text-blue-700 mt-0.5">{users.filter(u => u.savedAddresses?.length > 0).length}</p>
        </div>
        <div className="bg-white p-3.5 rounded-xl border border-purple-200 shadow-sm">
          <p className="text-xs text-purple-700 font-bold uppercase">Selected for Broadcast</p>
          <p className="text-xl font-bold text-purple-700 mt-0.5">{selectedUserIds.length}</p>
        </div>
      </div>

      {/* Header & Main Action Bar */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold">Customer Management</h2>
          <p className="text-xs text-ink/50">Manage accounts, delete users, send vouchers & bulk WhatsApp messages</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowBroadcast(!showBroadcast)}
            className="bg-green-600 hover:bg-green-700 text-white text-xs px-4 py-2.5 rounded-xl font-bold flex items-center gap-1.5 shadow-sm transition-colors"
          >
            <span>💬</span> {showBroadcast ? 'Hide WhatsApp Panel' : 'Bulk WhatsApp Broadcast'}
          </button>
        </div>
      </div>

      {error && <p className="text-red-600 text-sm bg-red-50 p-3 rounded-lg border border-red-200">{error}</p>}

      {/* 🚀 ADVANCED BULK WHATSAPP CAMPAIGN PANEL */}
      {showBroadcast && (
        <div className="bg-gradient-to-br from-green-50 to-emerald-50 border-2 border-green-300 rounded-2xl p-5 shadow-sm space-y-4 animate-in fade-in duration-200">
          <div className="flex justify-between items-start">
            <div>
              <h3 className="font-bold text-green-900 text-base flex items-center gap-2">
                <span>📢</span> Bulk WhatsApp Broadcast Center
              </h3>
              <p className="text-xs text-green-700 mt-0.5">
                Sabhi customers ko ek hi click se common message bhejein. <span className="font-bold">{'{name}'}</span> tag customer ke naam se auto-replace ho jayega.
              </p>
            </div>
            <span className="bg-green-200 text-green-900 text-xs font-bold px-3 py-1 rounded-full">
              🎯 {selectedUserIds.length} Selected
            </span>
          </div>

          <div>
            <label className="text-xs font-bold text-green-800 block mb-1">Campaign Message Text:</label>
            <textarea
              value={broadcastMsg}
              onChange={(e) => setBroadcastMsg(e.target.value)}
              placeholder="Type your bulk WhatsApp message..."
              className="w-full border border-green-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-green-500 bg-white shadow-inner"
              rows={3}
            />
            <p className="text-[11px] text-green-700 mt-1">
              Tip: You can use <code className="bg-green-100 px-1 py-0.5 rounded font-mono font-bold text-green-800">{'{name}'}</code> to personalize each message with customer's real name!
            </p>
          </div>

          {/* Broadcast Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-green-200">
            <button
              onClick={startBulkQueue}
              className="bg-green-600 hover:bg-green-700 text-white font-bold px-5 py-2.5 rounded-xl text-sm shadow-md flex items-center gap-2 transition-transform active:scale-95"
            >
              <span>🚀</span> Start WhatsApp Broadcast ({selectedUserIds.length})
            </button>
            <button
              onClick={copyAllNumbers}
              className="bg-white hover:bg-green-50 text-green-800 border border-green-400 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
              title="Copy comma-separated phone numbers"
            >
              <span>📋</span> Copy Numbers
            </button>
            <button
              onClick={exportCSV}
              className="bg-white hover:bg-green-50 text-green-800 border border-green-400 font-bold px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm"
              title="Export as CSV spreadsheet"
            >
              <span>📥</span> Export CSV List
            </button>
            <button
              onClick={toggleSelectAll}
              className="text-green-800 underline text-xs font-bold ml-auto px-2 py-1"
            >
              {selectedUserIds.length === eligiblePhoneCount ? 'Deselect All' : `Select All (${eligiblePhoneCount})`}
            </button>
          </div>
        </div>
      )}

      {/* 🚀 INTERACTIVE QUEUE MODAL (Handles Sequential Bulk Sending cleanly without popup blockage) */}
      {queueIndex !== null && queueList.length > 0 && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 shadow-2xl border border-green-200 space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex justify-between items-center pb-2 border-b">
              <h3 className="font-bold text-base text-ink flex items-center gap-2">
                <span>📲</span> Sending Bulk Campaign ({queueIndex + 1} of {queueList.length})
              </h3>
              <button onClick={handleCancelQueue} className="text-gray-400 hover:text-ink text-sm font-bold">✕</button>
            </div>

            {/* Current Recipient Card */}
            <div className="bg-green-50 rounded-xl p-4 border border-green-200">
              <p className="text-xs text-green-700 font-semibold uppercase">Currently Sending To:</p>
              <p className="text-lg font-bold text-green-950 mt-1">{queueList[queueIndex]?.name || 'Customer'}</p>
              <p className="text-sm font-mono text-green-800 font-bold">📞 {queueList[queueIndex]?.phone}</p>
            </div>

            {/* Progress Bar */}
            <div>
              <div className="flex justify-between text-xs text-ink/60 mb-1">
                <span>Progress:</span>
                <span className="font-bold">{Math.round(((queueIndex + 1) / queueList.length) * 100)}%</span>
              </div>
              <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                <div 
                  className="bg-green-600 h-2.5 rounded-full transition-all duration-300" 
                  style={{ width: `${((queueIndex + 1) / queueList.length) * 100}%` }}
                />
              </div>
            </div>

            <p className="text-xs text-ink/60 bg-slate-50 p-2.5 rounded-lg border text-center">
              WhatsApp tab open ho chuka hai. Message send karne ke baad neeche <strong>"Next Customer ➔"</strong> click karein.
            </p>

            <div className="flex gap-2 pt-2">
              <button
                onClick={handleNextQueue}
                className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-3 rounded-xl text-sm shadow-md transition-colors"
              >
                {queueIndex + 1 < queueList.length ? 'Send Next Customer ➔' : 'Done & Finish 🎉'}
              </button>
              <button
                onClick={handleCancelQueue}
                className="px-4 py-3 border border-ink/20 text-ink/70 font-bold rounded-xl text-xs hover:bg-slate-50"
              >
                Stop
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-3.5 rounded-xl border border-ink/10 shadow-sm flex justify-between items-center gap-3">
        <input
          placeholder="🔍 Search customers by Name, Email, or Mobile..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="border border-ink/20 rounded-lg px-3.5 py-2 text-xs w-72 outline-none focus:border-forest"
        />
        <div className="text-xs text-ink/60">
          Showing <span className="font-bold text-ink">{filtered.length}</span> of {users.length} customers
        </div>
      </div>

      {/* CUSTOMERS TABLE */}
      <div className="bg-white rounded-xl border border-ink/10 overflow-hidden shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left">
            <tr>
              <th className="p-3 w-10 text-center">
                <input
                  type="checkbox"
                  checked={selectedUserIds.length > 0 && selectedUserIds.length === eligiblePhoneCount}
                  onChange={toggleSelectAll}
                  className="rounded accent-forest cursor-pointer"
                  title="Select / Deselect all for WhatsApp"
                />
              </th>
              <th className="p-3">Customer</th>
              <th className="p-3">Mobile (WhatsApp)</th>
              <th className="p-3">Saved Addresses</th>
              <th className="p-3">Last Active</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {filtered.map((u) => {
              const hasPhone = formatPhone(u.phone).length >= 10
              const isSelected = selectedUserIds.includes(u.id)

              return (
                <tr key={u.id} className={isSelected ? 'bg-green-50/20' : ''}>
                  <td className="p-3 text-center">
                    {hasPhone ? (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleUserSelection(u.id)}
                        className="rounded accent-forest cursor-pointer"
                      />
                    ) : (
                      <span className="text-gray-300 text-xs">✕</span>
                    )}
                  </td>
                  <td className="p-3">
                    <p className="font-bold text-ink">{u.name || 'Anonymous User'}</p>
                    <p className="text-xs text-ink/50">{u.email || 'No email'}</p>
                  </td>
                  <td className="p-3 text-xs">
                    {hasPhone ? (
                      <span className="bg-green-100 text-green-800 font-bold px-2.5 py-1 rounded-full font-mono flex items-center gap-1 w-fit">
                        <span>💬</span> {u.phone}
                      </span>
                    ) : (
                      <span className="text-ink/30 italic">Not provided</span>
                    )}
                  </td>
                  <td className="p-3 text-xs max-w-[200px]">
                    {u.savedAddresses?.length > 0 ? (
                      <div className="space-y-1">
                        {u.savedAddresses.map((a, i) => (
                          <p key={i} className="text-ink/70 truncate bg-slate-50 px-2 py-0.5 rounded border border-ink/5 text-[11px]" title={a.text}>
                            📍 {a.text}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <span className="text-ink/30 italic">No addresses saved</span>
                    )}
                  </td>
                  <td className="p-3 text-xs text-ink/50">
                    {u.lastLogin?.toDate ? new Date(u.lastLogin.toDate()).toLocaleDateString() : '-'}
                  </td>
                  <td className="p-3 text-right space-x-1.5 whitespace-nowrap">
                    {/* Individual WhatsApp Button */}
                    {hasPhone && (
                      <button
                        onClick={() => handleSingleWhatsApp(u)}
                        className="bg-green-100 hover:bg-green-200 text-green-800 font-bold px-2.5 py-1 rounded-md text-xs transition-colors"
                        title="Direct WhatsApp chat"
                      >
                        💬 WhatsApp
                      </button>
                    )}
                    {/* Settle / Refund Button */}
                    <button
                      onClick={() => setSettleCustomer(u)}
                      className="bg-emerald-100 hover:bg-emerald-200 text-emerald-800 font-bold px-2.5 py-1 rounded-md text-xs transition-colors"
                      title="Settle / Refund payment via Bank or UPI"
                    >
                      💳 Settle / Refund
                    </button>
                    {/* Voucher Button */}
                    <button
                      onClick={() => { setVoucherUser(u); setVoucherAmount(''); setVoucherReason('') }}
                      className="bg-purple-100 hover:bg-purple-200 text-purple-700 font-bold px-2.5 py-1 rounded-md text-xs transition-colors"
                      title="Send Free Wallet Voucher"
                    >
                      🎁 Voucher
                    </button>
                    {/* Delete Customer Button */}
                    <button
                      onClick={() => handleDeleteCustomer(u)}
                      className="bg-red-100 hover:bg-red-200 text-red-700 font-bold px-2.5 py-1 rounded-md text-xs transition-colors"
                      title="Permanently Delete Customer"
                    >
                      🗑️ Delete
                    </button>
                  </td>
                </tr>
              )
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-ink/40">
                  Koi customer nahi mila.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* VOUCHER MODAL */}
      {voucherUser && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl animate-in zoom-in-95 duration-150">
            <h3 className="font-bold text-lg text-ink">🎁 Send Wallet Voucher</h3>
            <p className="text-xs text-ink/60">
              Customer: <span className="font-bold text-ink">{voucherUser.name || voucherUser.email}</span>
            </p>
            <div>
              <label className="text-xs font-bold text-ink/60 block mb-1">Voucher Amount (₹):</label>
              <input
                type="number"
                value={voucherAmount}
                onChange={(e) => setVoucherAmount(e.target.value)}
                placeholder="Amount (e.g. 100)"
                className="w-full border border-ink/20 rounded-xl p-3 text-sm focus:border-forest outline-none"
              />
            </div>
            <div>
              <label className="text-xs font-bold text-ink/60 block mb-1">Reason / Description:</label>
              <input
                value={voucherReason}
                onChange={(e) => setVoucherReason(e.target.value)}
                placeholder="Reason (e.g. Festival Special Bonus)"
                className="w-full border border-ink/20 rounded-xl p-3 text-sm focus:border-forest outline-none"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button 
                onClick={handleSendVoucher} 
                className="flex-1 bg-forest text-cream font-bold py-3 rounded-xl text-sm shadow hover:bg-forest-light"
              >
                Send ₹{voucherAmount || '0'} Voucher
              </button>
              <button 
                onClick={() => setVoucherUser(null)} 
                className="px-4 py-3 border border-ink/20 rounded-xl text-xs font-bold hover:bg-slate-50"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Customer Settlement & Refund Modal (Bank & UPI Transfer) */}
      {settleCustomer && (
        <CustomerSettlementModal
          customer={settleCustomer}
          onClose={() => setSettleCustomer(null)}
          onSuccess={(msg) => {
            alert(msg)
            setSettleCustomer(null)
          }}
        />
      )}
    </div>
  )
}
