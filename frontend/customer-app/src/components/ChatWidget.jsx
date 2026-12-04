import React, { useState, useEffect, useRef } from 'react'
import { db } from '../lib/firebase.js'
import {
  collection,
  doc,
  setDoc,
  addDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  increment,
  updateDoc
} from 'firebase/firestore'
import { useAuth } from '../context/AuthContext.jsx'

// Gentle synthesized notification chime when admin replies
function playChatChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)()
    const now = ctx.currentTime
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(587.33, now) // D5
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.12) // A5
    gain.gain.setValueAtTime(0.2, now)
    gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + 0.25)
  } catch (e) {
    // Audio context may be restricted by user gesture
  }
}

export default function ChatWidget() {
  const { user, userProfile } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState([])
  const [inputText, setInputText] = useState('')
  const [sending, setSending] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const messagesEndRef = useRef(null)
  const isInitialMount = useRef(true)

  // Persistent chatId (Auth UID or guest ID from localStorage)
  const [chatId, setChatId] = useState(() => {
    if (user?.uid) return user.uid
    let stored = localStorage.getItem('freshtokry_guest_chat_id')
    if (!stored) {
      stored = 'guest_' + Math.random().toString(36).substring(2, 10)
      localStorage.setItem('freshtokry_guest_chat_id', stored)
    }
    return stored
  })

  // Keep chatId in sync if user logs in
  useEffect(() => {
    if (user?.uid && chatId !== user.uid) {
      setChatId(user.uid)
    }
  }, [user])

  // Scroll to bottom on new message
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isOpen])

  // Listen for messages in real time
  useEffect(() => {
    if (!chatId) return

    const q = query(
      collection(db, 'supportChats', chatId, 'messages'),
      orderBy('createdAt', 'asc')
    )

    const unsub = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }))
      
      // If we received an admin message while chat was closed, show unread badge and chime
      if (!isInitialMount.current && msgs.length > 0) {
        const lastMsg = msgs[msgs.length - 1]
        if (lastMsg.sender === 'ADMIN') {
          playChatChime()
          if (!isOpen) {
            setUnreadCount((c) => c + 1)
          }
        }
      }
      isInitialMount.current = false
      setMessages(msgs)
    })

    return unsub
  }, [chatId, isOpen])

  // Reset unread count when opened
  useEffect(() => {
    if (isOpen) {
      setUnreadCount(0)
      if (chatId) {
        updateDoc(doc(db, 'supportChats', chatId), { unreadByCustomer: 0 }).catch(() => {})
      }
    }
  }, [isOpen, chatId])

  // Send message
  async function handleSendMessage(textToSend = null) {
    const text = (textToSend || inputText).trim()
    if (!text || sending) return

    setSending(true)
    if (!textToSend) setInputText('')

    try {
      const custName = userProfile?.name || user?.displayName || user?.email?.split('@')[0] || 'Customer'
      const custPhone = userProfile?.phone || user?.phoneNumber || ''
      const custEmail = user?.email || ''

      // 1. Ensure / update supportChats doc
      await setDoc(
        doc(db, 'supportChats', chatId),
        {
          customerId: chatId,
          customerName: custName,
          customerPhone: custPhone,
          customerEmail: custEmail,
          lastMessage: text,
          lastMessageSender: 'CUSTOMER',
          lastMessageAt: serverTimestamp(),
          unreadByAdmin: increment(1),
          unreadByCustomer: 0,
          status: 'OPEN',
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )

      // 2. Add message to subcollection
      await addDoc(collection(db, 'supportChats', chatId, 'messages'), {
        sender: 'CUSTOMER',
        senderName: custName,
        text,
        createdAt: serverTimestamp(),
        read: false,
      })
    } catch (err) {
      console.error('Error sending message:', err)
    } finally {
      setSending(false)
    }
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  const quickChips = [
    '📦 Where is my order?',
    '💳 Payment / Refund Issue',
    '🥬 Quality / Missing item',
    '🚴 Delivery Partner number',
  ]

  return (
    <>
      {/* Floating Chat Trigger Button */}
      {!isOpen && (
        <button
          onClick={() => setIsOpen(true)}
          className="fixed bottom-5 right-5 z-40 bg-forest text-cream font-bold px-4 py-3 rounded-full shadow-2xl flex items-center gap-2 hover:bg-forest-light active:scale-95 transition-all border-2 border-mango/40 group"
          title="Live Chat Support"
        >
          <div className="relative">
            <span className="text-xl group-hover:scale-110 transition-transform block">💬</span>
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-emerald-400 rounded-full border border-forest animate-pulse" />
          </div>
          <span className="text-xs font-semibold tracking-wide">Live Support</span>

          {unreadCount > 0 && (
            <span className="bg-mango text-forest text-[11px] font-extrabold w-5 h-5 rounded-full flex items-center justify-center animate-bounce shadow-sm">
              {unreadCount}
            </span>
          )}
        </button>
      )}

      {/* Floating Chat Window */}
      {isOpen && (
        <div className="fixed bottom-4 right-4 z-50 w-[92vw] sm:w-[380px] h-[520px] max-h-[85vh] bg-white rounded-2xl shadow-2xl border border-ink/10 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200">
          {/* Header */}
          <div className="bg-forest text-cream p-3.5 flex justify-between items-center shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <img
                  src="/logo.png"
                  alt="FreshTokry"
                  className="w-9 h-9 rounded-full bg-white object-contain p-0.5 shadow-sm"
                />
                <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-400 rounded-full border-2 border-forest" />
              </div>
              <div>
                <h3 className="font-bold text-sm leading-tight">FreshTokry Support</h3>
                <p className="text-[10px] text-cream/75 flex items-center gap-1">
                  <span className="inline-block w-1.5 h-1.5 bg-emerald-400 rounded-full" />
                  Online &middot; Direct Admin Chat
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                onClick={() => setIsOpen(false)}
                className="text-cream/70 hover:text-cream hover:bg-white/10 p-1.5 rounded-lg transition-colors text-sm"
                title="Close chat"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 p-3 overflow-y-auto space-y-2.5 bg-slate-50 text-xs">
            {/* System welcome greeting */}
            <div className="bg-white p-3 rounded-xl border border-ink/5 shadow-xs space-y-1">
              <p className="font-bold text-forest text-xs">🙏 Namaste!</p>
              <p className="text-ink/80 text-[11px] leading-relaxed">
                FreshTokry Live Support me aapka swagat hai. Kisi bhi order, refund ya delivery me sahayata ke liye yahan message karein, hum turant reply karenge!
              </p>
            </div>

            {/* Quick chips if conversation is new */}
            {messages.length === 0 && (
              <div className="space-y-1 pt-1">
                <p className="text-[10px] text-ink/40 font-semibold uppercase px-1">Common Questions:</p>
                <div className="flex flex-wrap gap-1.5">
                  {quickChips.map((chip, i) => (
                    <button
                      key={i}
                      onClick={() => handleSendMessage(chip)}
                      className="bg-white hover:bg-mango/20 hover:border-mango border border-ink/15 text-ink/80 text-[11px] font-medium px-2.5 py-1.5 rounded-lg transition-colors text-left"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Rendered messages */}
            {messages.map((m) => {
              const isCust = m.sender === 'CUSTOMER'
              const timeStr = m.createdAt?.toDate
                ? m.createdAt.toDate().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : ''

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isCust ? 'items-end' : 'items-start'} space-y-0.5`}
                >
                  <div
                    className={`max-w-[82%] px-3.5 py-2 rounded-2xl text-xs leading-relaxed ${
                      isCust
                        ? 'bg-forest text-cream rounded-br-xs shadow-xs'
                        : 'bg-white text-ink border border-ink/10 rounded-bl-xs shadow-xs'
                    }`}
                  >
                    {!isCust && (
                      <p className="text-[10px] font-bold text-forest mb-0.5">Admin Support</p>
                    )}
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

          {/* Input Box */}
          <div className="p-2.5 bg-white border-t border-ink/10 flex items-center gap-2">
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type your message here..."
              disabled={sending}
              className="flex-1 border border-ink/20 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-forest"
            />
            <button
              onClick={() => handleSendMessage()}
              disabled={sending || !inputText.trim()}
              className="bg-forest text-cream font-bold px-3.5 py-2 rounded-xl text-xs hover:bg-forest-light disabled:opacity-40 transition-all flex items-center gap-1 shadow-sm"
            >
              <span>Send</span>
              <span>➤</span>
            </button>
          </div>
        </div>
      )}
    </>
  )
}
