import React, { useState, useEffect, useRef } from 'react'
import { db } from '../lib/firebase.js'
import {
  collection,
  doc,
  query,
  orderBy,
  onSnapshot,
  addDoc,
  updateDoc,
  serverTimestamp,
  increment,
  deleteDoc
} from 'firebase/firestore'
import { pushWalletVoucher } from '../lib/api.js'

// Synthesized Incoming Customer Message Bell Alarm
function playCustomerMessageAlarm() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(659.25, now) // E5
    osc.frequency.exponentialRampToValueAtTime(1046.50, now + 0.15) // C6
    gain.gain.setValueAtTime(0.3, now)
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.3)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.3)
  } catch (e) {
    console.warn('Audio alarm blocked:', e)
  }
}

export default function SupportChats() {
  const [activeView, setActiveView] = useState('chats') // 'chats' | 'tickets'
  const [tickets, setTickets] = useState([])
  const [ticketNoteMap, setTicketNoteMap] = useState({})
  const [chats, setChats] = useState([])
  const [selectedChatId, setSelectedChatId] = useState(null)
  const [messages, setMessages] = useState([])
  const [replyText, setReplyText] = useState('')
  const [sending, setSending] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('ALL') // 'ALL' | 'UNREAD' | 'OPEN' | 'RESOLVED'
  const [soundEnabled, setSoundEnabled] = useState(true)

  // Voucher modal state
  const [showVoucherModal, setShowVoucherModal] = useState(false)
  const [voucherAmount, setVoucherAmount] = useState('50')
  const [voucherReason, setVoucherReason] = useState('Support Compensation')

  const messagesEndRef = useRef(null)
  const prevUnreadRef = useRef(0)
  const isInitialMount = useRef(true)

  // 1. Listen for all customer support chats
  useEffect(() => {
    const q = query(collection(db, 'supportChats'), orderBy('updatedAt', 'desc'))
    const unsub = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      setChats(data)

      // Total unread count check
      const totalUnread = data.reduce((sum, c) => sum + (c.unreadByAdmin || 0), 0)

      // Play alert chime when new unread messages arrive
      if (!isInitialMount.current && soundEnabled && totalUnread > prevUnreadRef.current) {
        playCustomerMessageAlarm()
      }
      prevUnreadRef.current = totalUnread
      if (isInitialMount.current) isInitialMount.current = false

      // Auto-select first chat if none selected
      if (!selectedChatId && data.length > 0) {
        setSelectedChatId(data[0].id)
      }
    })

    return unsub
  }, [soundEnabled, selectedChatId])

  // Real-time listener for Partner Support Tickets
  useEffect(() => {
    const q = query(collection(db, 'supportTickets'))
    const unsub = onSnapshot(q, (snapshot) => {
      const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      list.sort((a, b) => {
        const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0
        const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0
        return tb - ta
      })
      setTickets(list)
    }, () => {})
    return () => unsub()
  }, [])

  async function updateTicketStatus(ticket, nextStatus) {
    try {
      const note = ticketNoteMap[ticket.id] !== undefined ? ticketNoteMap[ticket.id] : (ticket.resolutionNote || '')
      await updateDoc(doc(db, 'supportTickets', ticket.id), {
        status: nextStatus,
        resolutionNote: note,
        updatedAt: serverTimestamp()
      })
    } catch (err) {
      alert('Ticket update error: ' + err.message)
    }
  }

  // 2. Listen for messages of selected chat
  useEffect(() => {
    if (!selectedChatId) {
      setMessages([])
      return
    }

    const q = query(
      collection(db, 'supportChats', selectedChatId, 'messages'),
      orderBy('createdAt', 'asc')
    )

    const unsub = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      setMessages(msgs)
    })

    // Mark as read by admin
    updateDoc(doc(db, 'supportChats', selectedChatId), {
      unreadByAdmin: 0
    }).catch(() => {})

    return unsub
  }, [selectedChatId])

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const selectedChat = chats.find((c) => c.id === selectedChatId)

  // Send admin reply
  async function handleSendReply(canned = null) {
    const text = (canned || replyText).trim()
    if (!text || !selectedChatId || sending) return

    setSending(true)
    if (!canned) setReplyText('')

    try {
      // 1. Add message to subcollection
      await addDoc(collection(db, 'supportChats', selectedChatId, 'messages'), {
        sender: 'ADMIN',
        senderName: 'FreshTokry Support',
        text,
        createdAt: serverTimestamp(),
        read: false,
      })

      // 2. Update chat metadata
      await updateDoc(doc(db, 'supportChats', selectedChatId), {
        lastMessage: text,
        lastMessageSender: 'ADMIN',
        lastMessageAt: serverTimestamp(),
        unreadByAdmin: 0,
        unreadByCustomer: increment(1),
        updatedAt: serverTimestamp(),
      })
    } catch (err) {
      alert('Error sending reply: ' + err.message)
    } finally {
      setSending(false)
    }
  }

  // Toggle status
  async function handleToggleStatus(chat) {
    const nextStatus = chat.status === 'RESOLVED' ? 'OPEN' : 'RESOLVED'
    try {
      await updateDoc(doc(db, 'supportChats', chat.id), {
        status: nextStatus,
        updatedAt: serverTimestamp()
      })
    } catch (err) {
      alert('Error updating status: ' + err.message)
    }
  }

  // Delete chat
  async function handleDeleteChat(chat) {
    if (!window.confirm(`Kya aap "${chat.customerName || 'is customer'}" ki chat history delete karna chahte hain?`)) return
    try {
      await deleteDoc(doc(db, 'supportChats', chat.id))
      if (selectedChatId === chat.id) {
        setSelectedChatId(null)
      }
    } catch (err) {
      alert('Error deleting chat: ' + err.message)
    }
  }

  // Send wallet compensation voucher
  async function handleSendCompensation() {
    if (!selectedChat?.customerId || !voucherAmount) return
    try {
      await pushWalletVoucher(selectedChat.customerId, Number(voucherAmount), voucherReason || 'Support Compensation')
      await handleSendReply(`🎁 Humne aapke FreshTokry Wallet me ₹${voucherAmount} credit kar diye hain (${voucherReason}). Shukriya!`)
      setShowVoucherModal(false)
      alert(`₹${voucherAmount} ka voucher successfully customer wallet me credit ho gaya!`)
    } catch (err) {
      alert('Voucher credit karne me error: ' + err.message)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendReply()
    }
  }

  // Filtered chats
  const filteredChats = chats.filter((c) => {
    const matchesFilter =
      filter === 'ALL'
        ? true
        : filter === 'UNREAD'
        ? (c.unreadByAdmin || 0) > 0
        : c.status === filter

    const q = search.toLowerCase().trim()
    if (!q) return matchesFilter
    const nameMatch = (c.customerName || '').toLowerCase().includes(q)
    const phoneMatch = (c.customerPhone || '').includes(q)
    const msgMatch = (c.lastMessage || '').toLowerCase().includes(q)
    return matchesFilter && (nameMatch || phoneMatch || msgMatch)
  })

  const cannedResponses = [
    'Aapka order nikal chuka hai aur agle 10 min me delivery ho jayegi.',
    'Rider se baat ho gayi hai, wo aapki di gayi location par pahunch rahe hain.',
    'Khed hai! Humne is item ka refund process initiate kar diya hai.',
    'Shukriya! Kya hum kisi aur cheez me aapki sahayata kar sakte hain?'
  ]

  const totalUnread = chats.reduce((sum, c) => sum + (c.unreadByAdmin || 0), 0)

  return (
    <div className="space-y-4">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-2">
        <div>
          <h2 className="text-xl font-bold flex items-center gap-2">
            💬 Live Chat Support Center
            {totalUnread > 0 && (
              <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full animate-pulse">
                {totalUnread} Unread
              </span>
            )}
          </h2>
          <p className="text-xs text-ink/50">Real-time two-way customer messaging & issue resolution</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-slate-100 p-1 rounded-xl border border-ink/10">
            <button
              onClick={() => setActiveView('chats')}
              className={`text-xs font-bold px-3 py-1 rounded-lg transition-colors ${activeView === 'chats' ? 'bg-forest text-white shadow-sm' : 'text-ink/70'}`}
            >
              💬 Customer Chats ({chats.length})
            </button>
            <button
              onClick={() => setActiveView('tickets')}
              className={`text-xs font-bold px-3 py-1 rounded-lg transition-colors ${activeView === 'tickets' ? 'bg-forest text-white shadow-sm' : 'text-ink/70'}`}
            >
              🎫 Partner Tickets ({tickets.filter(t => t.status !== 'RESOLVED').length} Open)
            </button>
          </div>
          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={`text-xs font-bold px-3 py-1.5 rounded-full border transition-colors flex items-center gap-1 ${
              soundEnabled ? 'bg-green-100 text-green-800 border-green-300' : 'bg-slate-100 text-slate-600 border-slate-300'
            }`}
          >
            {soundEnabled ? '🔔 Alert Chimes Active' : '🔇 Chimes Muted'}
          </button>
          <button
            onClick={playCustomerMessageAlarm}
            className="text-[11px] bg-forest/10 text-forest font-bold px-2.5 py-1.5 rounded-lg border border-forest/20 hover:bg-forest/20"
          >
            🔔 Test Sound
          </button>
        </div>
      </div>

      {activeView === 'tickets' ? (
        <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm space-y-3">
          <div className="flex justify-between items-center border-b border-ink/10 pb-2">
            <h3 className="font-bold text-sm text-ink">🎫 Delivery Partner Support Tickets ({tickets.length})</h3>
            <span className="text-xs text-ink/50">Updates reflect live in Partner App</span>
          </div>
          {tickets.length === 0 ? (
            <p className="text-center py-12 text-ink/40 text-sm">No partner support tickets raised yet.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="border border-ink/10 rounded-xl p-3.5 bg-slate-50/60 space-y-2">
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-ink">#{t.id.slice(0, 8)}</span>
                        <span className="text-[11px] font-bold bg-blue-100 text-blue-800 px-2 py-0.5 rounded">{t.category || 'General'}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${t.status === 'RESOLVED' ? 'bg-green-100 text-green-800' : t.status === 'IN_PROGRESS' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'}`}>
                          {t.status || 'OPEN'}
                        </span>
                      </div>
                      <p className="font-bold text-sm text-ink mt-1">{t.subject || 'Support Query'}</p>
                      <p className="text-xs text-ink/70 mt-0.5">{t.description}</p>
                      <p className="text-[11px] text-ink/50 mt-1">
                        Rider: <strong>{t.riderName || t.raisedBy || 'Partner'}</strong> {t.riderPhone ? `(${t.riderPhone})` : ''} {t.orderId ? `• Order: ${t.orderId}` : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-ink/10">
                    <input
                      type="text"
                      placeholder="Write resolution note for partner..."
                      value={ticketNoteMap[t.id] !== undefined ? ticketNoteMap[t.id] : (t.resolutionNote || '')}
                      onChange={(e) => setTicketNoteMap({ ...ticketNoteMap, [t.id]: e.target.value })}
                      className="flex-1 border border-ink/20 rounded-lg px-3 py-1.5 text-xs bg-white"
                    />
                    <div className="flex gap-1.5">
                      <button
                        onClick={() => updateTicketStatus(t, 'IN_PROGRESS')}
                        className="px-3 py-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold rounded-lg"
                      >
                        In Progress
                      </button>
                      <button
                        onClick={() => updateTicketStatus(t, 'RESOLVED')}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg"
                      >
                        ✅ Resolve
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
      <>
      /* Main Chat Interface Split-Pane */
      <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-sm grid grid-cols-1 md:grid-cols-12 min-h-[620px] max-h-[82vh]">
        {/* ========== LEFT PANE: CONVERSATION LIST (4 cols) ========== */}
        <div className="md:col-span-4 border-r border-ink/10 flex flex-col bg-slate-50/50">
          {/* Search & Filter Toolbar */}
          <div className="p-3 border-b border-ink/10 space-y-2 bg-white">
            <div className="relative">
              <input
                type="text"
                placeholder="🔍 Search name, phone, message..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-ink/20 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-forest"
              />
              {search && (
                <button
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1.5 text-xs text-ink/40 hover:text-ink"
                >
                  ✕
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {[
                { id: 'ALL', label: `All (${chats.length})` },
                { id: 'UNREAD', label: `Unread (${totalUnread})` },
                { id: 'OPEN', label: 'Open' },
                { id: 'RESOLVED', label: 'Resolved' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setFilter(tab.id)}
                  className={`text-[11px] px-2.5 py-1 rounded-full font-semibold transition-colors whitespace-nowrap ${
                    filter === tab.id
                      ? 'bg-forest text-cream'
                      : 'bg-ink/5 text-ink/70 hover:bg-ink/10'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chats Scroll List */}
          <div className="flex-1 overflow-y-auto divide-y divide-ink/5">
            {filteredChats.map((chat) => {
              const isSelected = chat.id === selectedChatId
              const hasUnread = (chat.unreadByAdmin || 0) > 0
              const timeStr = chat.lastMessageAt?.toDate
                ? chat.lastMessageAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : ''

              return (
                <div
                  key={chat.id}
                  onClick={() => setSelectedChatId(chat.id)}
                  className={`p-3 cursor-pointer transition-colors flex items-start gap-3 ${
                    isSelected
                      ? 'bg-amber-50/70 border-l-4 border-l-forest'
                      : hasUnread
                      ? 'bg-green-50/60 hover:bg-green-50'
                      : 'hover:bg-slate-100/70 bg-white'
                  }`}
                >
                  {/* Avatar */}
                  <div className="relative flex-shrink-0">
                    <div className="w-10 h-10 rounded-full bg-forest/10 border border-forest/20 flex items-center justify-center font-bold text-forest text-sm">
                      {chat.customerName?.charAt(0)?.toUpperCase() || 'C'}
                    </div>
                    {hasUnread && (
                      <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border-2 border-white" />
                    )}
                  </div>

                  {/* Details */}
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline mb-0.5">
                      <h4 className="font-bold text-xs text-ink truncate">
                        {chat.customerName || 'Anonymous Customer'}
                      </h4>
                      {timeStr && <span className="text-[10px] text-ink/40 font-mono">{timeStr}</span>}
                    </div>

                    <p className="text-[11px] text-ink/60 truncate">
                      {chat.lastMessageSender === 'ADMIN' ? 'You: ' : ''}
                      {chat.lastMessage || 'No messages yet'}
                    </p>

                    <div className="flex items-center gap-1.5 mt-1.5">
                      {chat.customerPhone && (
                        <span className="text-[10px] text-ink/50 font-mono">
                          📞 {chat.customerPhone}
                        </span>
                      )}
                      {chat.status === 'RESOLVED' && (
                        <span className="text-[9px] bg-slate-100 text-slate-600 font-semibold px-1.5 py-0.2 rounded">
                          Resolved
                        </span>
                      )}
                      {hasUnread && (
                        <span className="ml-auto bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                          {chat.unreadByAdmin} new
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}

            {filteredChats.length === 0 && (
              <div className="p-8 text-center text-ink/40 text-xs">
                No customer chats found.
              </div>
            )}
          </div>
        </div>

        {/* ========== RIGHT PANE: ACTIVE CONVERSATION (8 cols) ========== */}
        <div className="md:col-span-8 flex flex-col bg-white">
          {selectedChat ? (
            <>
              {/* Conversation Top Header */}
              <div className="p-3.5 border-b border-ink/10 flex justify-between items-center bg-slate-50/70">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-forest text-cream flex items-center justify-center font-bold text-base shadow-sm">
                    {selectedChat.customerName?.charAt(0)?.toUpperCase() || 'C'}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-ink">{selectedChat.customerName || 'Customer'}</h3>
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        selectedChat.status === 'RESOLVED'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        {selectedChat.status === 'RESOLVED' ? 'RESOLVED' : 'ACTIVE'}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink/60 flex items-center gap-2">
                      {selectedChat.customerPhone && <span>📞 {selectedChat.customerPhone}</span>}
                      {selectedChat.customerEmail && <span>✉️ {selectedChat.customerEmail}</span>}
                    </p>
                  </div>
                </div>

                {/* Top Action Buttons */}
                <div className="flex items-center gap-1.5">
                  {selectedChat.customerPhone && (
                    <a
                      href={`https://wa.me/91${selectedChat.customerPhone.replace(/[^0-9]/g, '').slice(-10)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 font-bold px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                      title="Open WhatsApp chat with customer"
                    >
                      💬 WhatsApp
                    </a>
                  )}

                  <button
                    onClick={() => setShowVoucherModal(true)}
                    className="text-[11px] bg-mango/20 text-forest hover:bg-mango/30 border border-mango/30 font-bold px-2.5 py-1.5 rounded-lg transition-colors flex items-center gap-1"
                    title="Send wallet credit voucher"
                  >
                    🎁 Credit Voucher
                  </button>

                  <button
                    onClick={() => handleToggleStatus(selectedChat)}
                    className="text-[11px] bg-slate-100 hover:bg-slate-200 text-ink/70 font-bold px-2.5 py-1.5 rounded-lg border border-ink/15 transition-colors"
                  >
                    {selectedChat.status === 'RESOLVED' ? 'Reopen' : 'Mark Resolved'}
                  </button>

                  <button
                    onClick={() => handleDeleteChat(selectedChat)}
                    className="text-[11px] bg-rose-50 text-rose-600 hover:bg-rose-100 border border-rose-200 font-bold p-1.5 rounded-lg transition-colors"
                    title="Delete Chat History"
                  >
                    🗑️
                  </button>
                </div>
              </div>

              {/* Messages Thread Feed */}
              <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/40 text-xs">
                {messages.map((m) => {
                  const isCust = m.sender === 'CUSTOMER'
                  const timeStr = m.createdAt?.toDate
                    ? m.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    : ''

                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isCust ? 'items-start' : 'items-end'} space-y-0.5`}
                    >
                      <div
                        className={`max-w-[75%] px-4 py-2.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                          isCust
                            ? 'bg-white text-ink border border-ink/10 rounded-bl-xs'
                            : 'bg-forest text-cream rounded-br-xs'
                        }`}
                      >
                        <p className={`text-[10px] font-bold mb-0.5 ${isCust ? 'text-forest' : 'text-mango'}`}>
                          {isCust ? (selectedChat.customerName || 'Customer') : 'Support Admin'}
                        </p>
                        <p className="break-words whitespace-pre-wrap">{m.text}</p>
                      </div>
                      {timeStr && (
                        <span className="text-[9px] text-ink/40 px-1 font-mono">
                          {timeStr}
                        </span>
                      )}
                    </div>
                  )
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Quick Canned Responses Bar */}
              <div className="px-3 py-1.5 bg-slate-100 border-t border-ink/5 flex items-center gap-1.5 overflow-x-auto text-[11px]">
                <span className="text-[10px] text-ink/40 font-bold uppercase whitespace-nowrap">Quick:</span>
                {cannedResponses.map((res, i) => (
                  <button
                    key={i}
                    onClick={() => handleSendReply(res)}
                    className="bg-white hover:bg-mango/20 hover:border-mango border border-ink/15 text-ink/80 px-2.5 py-1 rounded-lg whitespace-nowrap transition-colors"
                  >
                    {res.slice(0, 36)}...
                  </button>
                ))}
              </div>

              {/* Reply Input Bar */}
              <div className="p-3 border-t border-ink/10 bg-white flex items-center gap-2">
                <input
                  type="text"
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={`Reply to ${selectedChat.customerName || 'Customer'}...`}
                  disabled={sending}
                  className="flex-1 border border-ink/20 rounded-xl px-3.5 py-2.5 text-xs focus:outline-none focus:border-forest"
                />
                <button
                  onClick={() => handleSendReply()}
                  disabled={sending || !replyText.trim()}
                  className="bg-forest text-cream font-bold px-4 py-2.5 rounded-xl text-xs hover:bg-forest-light disabled:opacity-40 transition-all shadow-sm flex items-center gap-1.5"
                >
                  <span>{sending ? 'Sending...' : 'Send Reply'}</span>
                  <span>➤</span>
                </button>
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-ink/40">
              <span className="text-5xl mb-3">💬</span>
              <h3 className="font-bold text-base text-ink/60">No Conversation Selected</h3>
              <p className="text-xs max-w-sm mt-1">Select a customer chat from the list on the left to start live communication.</p>
            </div>
          )}
        </div>
      </div>

      {/* Voucher Compensation Modal */}
      {showVoucherModal && selectedChat && (
        <div className="fixed inset-0 bg-ink/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-ink/10 space-y-4">
            <h3 className="font-bold text-base text-ink flex items-center gap-2">
              🎁 Credit Wallet Compensation
            </h3>
            <p className="text-xs text-ink/60">
              Customer: <strong>{selectedChat.customerName}</strong> ({selectedChat.customerPhone || selectedChat.customerId})
            </p>

            <div>
              <label className="text-xs font-bold text-ink/70 block mb-1">Voucher Amount (₹)</label>
              <input
                type="number"
                value={voucherAmount}
                onChange={(e) => setVoucherAmount(e.target.value)}
                placeholder="50"
                className="w-full border border-ink/20 rounded-lg p-2 text-sm font-bold text-forest"
              />
            </div>

            <div>
              <label className="text-xs font-bold text-ink/70 block mb-1">Reason / Description</label>
              <input
                type="text"
                value={voucherReason}
                onChange={(e) => setVoucherReason(e.target.value)}
                placeholder="Support Compensation / Delayed Order"
                className="w-full border border-ink/20 rounded-lg p-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setShowVoucherModal(false)}
                className="text-xs px-3 py-1.5 rounded-lg border border-ink/20 text-ink/60 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSendCompensation}
                className="text-xs px-4 py-1.5 rounded-lg bg-forest text-cream font-bold hover:bg-forest-light"
              >
                Credit Now & Notify
              </button>
            </div>
          </div>
        </div>
      )}
      </>
      )}
    </div>
  )
}
