import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import {
  collection,
  addDoc,
  query,
  where,
  onSnapshot,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore'

export default function SupportPage({ user, onNavigate }) {
  const [activeTab, setActiveTab] = useState('faq') // 'faq' | 'raise' | 'my_tickets'
  const [expandedFaqCategory, setExpandedFaqCategory] = useState('payment')
  const [openFaqIndex, setOpenFaqIndex] = useState(null)

  // Raise Ticket Form State
  const [category, setCategory] = useState('Payment Issues')
  const [orderId, setOrderId] = useState('')
  const [subject, setSubject] = useState('')
  const [description, setDescription] = useState('')
  const [priority, setPriority] = useState('Medium')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitSuccess, setSubmitSuccess] = useState(null)
  const [error, setError] = useState(null)

  // My Tickets State
  const [tickets, setTickets] = useState([])
  const [loadingTickets, setLoadingTickets] = useState(true)
  const [selectedTicket, setSelectedTicket] = useState(null)

  // Real-time listener for user's support tickets from Firestore
  useEffect(() => {
    if (!user) {
      setLoadingTickets(false)
      return
    }

    setLoadingTickets(true)
    const q = query(
      collection(db, 'supportTickets'),
      where('raisedBy', '==', user.uid)
    )

    const unsub = onSnapshot(
      q,
      (snapshot) => {
        const fetched = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...docSnap.data(),
        }))
        // Sort client-side by createdAt descending to avoid composite index requirements
        fetched.sort((a, b) => {
          const timeA = a.createdAt?.toMillis ? a.createdAt.toMillis() : (a.createdAt?.seconds ? a.createdAt.seconds * 1000 : 0)
          const timeB = b.createdAt?.toMillis ? b.createdAt.toMillis() : (b.createdAt?.seconds ? b.createdAt.seconds * 1000 : 0)
          return timeB - timeA
        })
        setTickets(fetched)
        setLoadingTickets(false)
      },
      (err) => {
        console.warn('SupportPage tickets listener error:', err)
        setTickets([])
        setLoadingTickets(false)
      }
    )

    return () => unsub()
  }, [user])

  const faqCategories = [
    {
      id: 'payment',
      title: 'Payment & Payouts',
      emoji: '💰',
      faqs: [
        {
          q: 'When and how are my weekly delivery payouts credited?',
          a: 'Payouts are processed automatically every Tuesday directly to your registered bank account or UPI ID. You can also request instant daily withdrawal for a nominal ₹2 processing fee.'
        },
        {
          q: 'Why is there a discrepancy in Cash On Delivery (COD) balance?',
          a: 'COD cash collected must be deposited to the dark store cashier or settled via in-app UPI QR within 24 hours. If there is a mismatch, raise a ticket with the Order ID and cash receipt.'
        },
        {
          q: 'How are peak surge multipliers and rainy day bonuses calculated?',
          a: 'During high demand or bad weather, orders automatically receive +₹5 to +₹20 extra payout per delivery. You will see this surge tag clearly indicated in your shift earnings.'
        },
        {
          q: 'What if a customer refuses UPI payment or cash at the doorstep?',
          a: 'Never hand over the package before receiving payment confirmation. If the customer refuses payment, tap "Customer Issue" in active order screen and contact store dispatch immediately.'
        }
      ]
    },
    {
      id: 'orders',
      title: 'Order & Delivery Issues',
      emoji: '📦',
      faqs: [
        {
          q: 'What should I do if the Dark Store packaging is delayed?',
          a: 'If dark store staff takes more than 5 minutes after your arrival, mark "Store Delay" on your screen. Your On-Time rating will not be penalized for dark store preparation delays.'
        },
        {
          q: 'Customer is not answering the phone or door buzzer?',
          a: 'Attempt calling at least 3 times with 1-minute intervals. If unanswered after 5 minutes, mark "Customer Unreachable" to initiate return procedure to the dispatch hub.'
        },
        {
          q: 'What if groceries get damaged or liquid leaks during transit?',
          a: 'Do not deliver damaged groceries to the customer. Take a photo of the damaged items, mark "Transit Damage" in order support, and return the packet to the fulfillment store for immediate replacement.'
        },
        {
          q: 'Customer provided an incorrect or far-away address?',
          a: 'If the new delivery address is more than 1 km away from the original pin, inform support. You will receive additional distance compensation of ₹10/km for the detour.'
        }
      ]
    },
    {
      id: 'account',
      title: 'Account & Profile',
      emoji: '👤',
      faqs: [
        {
          q: 'How do I update my registered mobile number or bank account?',
          a: 'Go to Profile > Edit Bank Details. For phone number changes, submit a support ticket along with a selfie holding your Aadhar card for identity verification.'
        },
        {
          q: 'Why is my KYC application status showing "Pending Review"?',
          a: 'Document verification typically takes 2 to 6 hours during working hours (8 AM - 10 PM). Ensure all uploaded photos of your Driving License and RC are clear and readable.'
        },
        {
          q: 'Can I change my assigned delivery zone or dark store hub?',
          a: 'Yes, you can request a zone transfer once every 30 days by raising an Account ticket specifying your preferred Dark Store location.'
        },
        {
          q: 'What is the minimum rating required to keep my account active?',
          a: 'Delivery partners must maintain a customer rating above 4.2 / 5.0. If your rating drops, you will be invited for a quick refresher training session to help improve.'
        }
      ]
    },
    {
      id: 'vehicle',
      title: 'Vehicle & Documents',
      emoji: '🛵',
      faqs: [
        {
          q: 'How do I update expired vehicle insurance or Driving License?',
          a: 'You can upload renewed documents in Profile > Documents. Please submit at least 7 days before expiry to prevent temporary account suspension.'
        },
        {
          q: 'Can I switch from an EV/Bicycle to a Petrol Motorbike?',
          a: 'Yes! Update your vehicle type under Vehicle Settings and upload the valid RC and Driving License of the motorbike. Approval takes less than 2 hours.'
        },
        {
          q: 'What should I do in case of a bike breakdown during active delivery?',
          a: 'Immediately tap "Breakdown SOS" or call the Rider Emergency Line. A nearby backup captain will be assigned to take over the package so the customer order is not delayed.'
        },
        {
          q: 'Is a Pollution Under Control (PUC) certificate mandatory?',
          a: 'Yes, as per transport regulations for petrol/diesel two-wheelers, a valid PUC is required. EV riders are exempted from PUC.'
        }
      ]
    }
  ]

  async function handleRaiseTicket(e) {
    e.preventDefault()
    setError(null)
    setSubmitSuccess(null)

    if (!description.trim()) {
      setError('Please provide a detailed description of your issue.')
      return
    }

    setIsSubmitting(true)
    try {
      const ticketNum = `TKT-${Math.floor(100000 + Math.random() * 900000)}`
      const partnerName = user?.displayName ? user.displayName.split('|')[0] : (user?.email || 'Partner')

      const ticketPayload = {
        ticketNumber: ticketNum,
        raisedBy: user?.uid || 'anonymous_partner',
        partnerName: partnerName,
        partnerEmail: user?.email || '',
        partnerPhone: user?.phoneNumber || '',
        category: category,
        orderId: orderId.trim() || null,
        subject: subject.trim() || `${category} Query`,
        description: description.trim(),
        priority: priority,
        status: 'Open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }

      await addDoc(collection(db, 'supportTickets'), ticketPayload)

      setSubmitSuccess(`Ticket #${ticketNum} submitted successfully! Our Captain Helpdesk will respond within 30 minutes.`)
      setSubject('')
      setDescription('')
      setOrderId('')
      setPriority('Medium')
      // Switch to tickets tab after a brief delay
      setTimeout(() => {
        setActiveTab('my_tickets')
      }, 1800)
    } catch (err) {
      console.error('Error submitting support ticket:', err)
      setError(err.message || 'Failed to submit ticket. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  function formatDate(timestamp) {
    if (!timestamp) return 'Just now'
    try {
      const date = timestamp.toDate ? timestamp.toDate() : new Date(timestamp)
      return date.toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      })
    } catch {
      return 'Recent'
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20">
      {/* Header */}
      <header className="bg-forest text-cream px-4 pt-4 pb-5 shadow-md sticky top-0 z-20">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={() => onNavigate ? onNavigate('menu') : window.history.back()}
              className="flex items-center gap-1.5 text-cream/90 hover:text-cream bg-cream/10 hover:bg-cream/20 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
            >
              <span>←</span> Back
            </button>
            <div className="text-center">
              <h1 className="font-display font-bold text-lg text-cream">Partner Help & Support</h1>
              <p className="text-[10px] text-cream/70">24/7 Dedicated Captain Assistance</p>
            </div>
            <div className="w-16 flex justify-end">
              <a
                href="tel:1800123456"
                className="bg-mango text-forest font-bold text-[11px] px-2.5 py-1 rounded-full flex items-center gap-1 shadow-sm hover:opacity-90"
              >
                <span>📞</span> SOS
              </a>
            </div>
          </div>

          {/* Navigation Sub-Tabs */}
          <div className="flex bg-cream/15 p-1 rounded-xl gap-1 text-xs">
            <button
              onClick={() => setActiveTab('faq')}
              className={`flex-1 py-1.5 rounded-lg font-bold transition-all text-xs flex items-center justify-center gap-1 ${
                activeTab === 'faq'
                  ? 'bg-mango text-forest shadow-sm'
                  : 'text-cream/80 hover:text-cream'
              }`}
            >
              <span>📚</span> FAQs
            </button>
            <button
              onClick={() => setActiveTab('raise')}
              className={`flex-1 py-1.5 rounded-lg font-bold transition-all text-xs flex items-center justify-center gap-1 ${
                activeTab === 'raise'
                  ? 'bg-mango text-forest shadow-sm'
                  : 'text-cream/80 hover:text-cream'
              }`}
            >
              <span>✍️</span> Raise Ticket
            </button>
            <button
              onClick={() => setActiveTab('my_tickets')}
              className={`flex-1 py-1.5 rounded-lg font-bold transition-all text-xs flex items-center justify-center gap-1 ${
                activeTab === 'my_tickets'
                  ? 'bg-mango text-forest shadow-sm'
                  : 'text-cream/80 hover:text-cream'
              }`}
            >
              <span>🎫</span> My Tickets ({tickets.length})
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Quick Helpline Floating Banner */}
        <div className="bg-gradient-to-r from-forest to-forest-light text-cream rounded-2xl p-3.5 shadow-sm flex items-center justify-between border border-forest-light">
          <div className="flex items-center gap-2.5">
            <span className="text-2xl">⚡</span>
            <div>
              <p className="text-xs font-bold text-cream">Emergency Partner Hotline</p>
              <p className="text-[10px] text-cream/70">Breakdown, Accident or Dark Store Escalations</p>
            </div>
          </div>
          <a
            href="tel:18002004949"
            className="bg-mango text-forest font-bold text-xs px-3 py-1.5 rounded-xl hover:opacity-90 shadow-sm"
          >
            Call 1800-200-4949
          </a>
        </div>

        {/* TAB 1: FAQ ACCORDION */}
        {activeTab === 'faq' && (
          <div className="space-y-4">
            {/* Category Selector Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {faqCategories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    setExpandedFaqCategory(cat.id)
                    setOpenFaqIndex(null)
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-all flex items-center gap-1.5 ${
                    expandedFaqCategory === cat.id
                      ? 'bg-forest text-cream border-forest shadow-sm'
                      : 'bg-white text-ink/70 border-ink/10 hover:border-ink/20'
                  }`}
                >
                  <span>{cat.emoji}</span>
                  <span>{cat.title}</span>
                </button>
              ))}
            </div>

            {/* Questions for Selected Category */}
            {faqCategories
              .filter((c) => c.id === expandedFaqCategory)
              .map((cat) => (
                <div key={cat.id} className="space-y-2.5">
                  {cat.faqs.map((faq, idx) => {
                    const isOpen = openFaqIndex === idx
                    return (
                      <div
                        key={idx}
                        className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-xs transition"
                      >
                        <button
                          onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                          className="w-full p-3.5 text-left flex justify-between items-center gap-2 hover:bg-slate-50"
                        >
                          <span className="font-bold text-xs text-ink leading-snug flex items-center gap-2">
                            <span className="text-forest text-sm font-extrabold">Q.</span>
                            {faq.q}
                          </span>
                          <span className={`text-xs font-bold text-forest transition-transform ${isOpen ? 'rotate-180' : ''}`}>
                            ▼
                          </span>
                        </button>
                        {isOpen && (
                          <div className="px-3.5 pb-3.5 pt-1 text-xs text-ink/70 border-t border-ink/5 bg-slate-50/50 leading-relaxed">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ))}

            {/* Can't find answer prompt */}
            <div className="bg-cream rounded-2xl p-4 border border-ink/10 text-center space-y-2">
              <span className="text-2xl block">💬</span>
              <p className="text-xs font-bold text-ink">Still have an unresolved query?</p>
              <p className="text-[11px] text-ink/60 max-w-xs mx-auto">
                Create a support ticket and our team will get in touch with you within 30 minutes.
              </p>
              <p className="text-[11px] text-ink/70">
                Or email Partner Desk:{' '}
                <a href="mailto:partnersupport@freshtokry.com" className="font-bold text-forest underline">
                  partnersupport@freshtokry.com
                </a>
              </p>
              <button
                onClick={() => setActiveTab('raise')}
                className="bg-forest text-cream text-xs font-bold px-4 py-2 rounded-xl shadow-sm hover:opacity-90 mt-1"
              >
                Raise Support Ticket ➔
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: RAISE SUPPORT TICKET FORM */}
        {activeTab === 'raise' && (
          <form
            onSubmit={handleRaiseTicket}
            className="bg-white rounded-2xl border border-ink/10 p-5 shadow-sm space-y-4"
          >
            <div className="border-b border-ink/10 pb-3">
              <h2 className="font-display font-bold text-base text-ink flex items-center gap-1.5">
                <span>✍️</span> Create Helpdesk Ticket
              </h2>
              <p className="text-[11px] text-ink/50 mt-0.5">
                Please describe your issue with relevant details for faster resolution.
              </p>
            </div>

            {submitSuccess && (
              <div className="bg-green-50 text-green-800 text-xs p-3 rounded-xl border border-green-200 font-semibold flex items-center gap-2">
                <span>✅</span> {submitSuccess}
              </div>
            )}

            {error && (
              <div className="bg-red-50 text-red-700 text-xs p-3 rounded-xl border border-red-200 font-semibold flex items-center gap-2">
                <span>⚠️</span> {error}
              </div>
            )}

            {/* Category Dropdown */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Select Issue Category *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-slate-50 border border-ink/20 rounded-xl p-2.5 text-xs text-ink font-semibold outline-none focus:border-forest transition"
              >
                <option value="Payment Issues">💰 Payment & Payout Issues</option>
                <option value="Order Issues">📦 Order & Customer Delivery Issue</option>
                <option value="Account & KYC">👤 Account, Bank & KYC Verification</option>
                <option value="Vehicle & Documents">🛵 Vehicle, DL & Insurance Renewal</option>
                <option value="App Bug & Technical">📱 App Bug / GPS Technical Glitch</option>
                <option value="Incentives & Ratings">⭐ Rating Dispute & Target Incentives</option>
              </select>
            </div>

            {/* Optional Order ID */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Related Order ID <span className="text-ink/40 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                value={orderId}
                onChange={(e) => setOrderId(e.target.value)}
                placeholder="e.g., ORD-782910 or #4928"
                className="w-full bg-slate-50 border border-ink/20 rounded-xl p-2.5 text-xs text-ink outline-none focus:border-forest"
              />
            </div>

            {/* Subject */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Ticket Subject *
              </label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your query"
                className="w-full bg-slate-50 border border-ink/20 rounded-xl p-2.5 text-xs text-ink outline-none focus:border-forest"
                required
              />
            </div>

            {/* Priority Selector */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Priority Level
              </label>
              <div className="grid grid-cols-3 gap-2">
                {['Low', 'Medium', 'High'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`py-2 rounded-xl text-xs font-bold border transition ${
                      priority === p
                        ? p === 'High'
                          ? 'bg-red-600 text-white border-red-600'
                          : p === 'Medium'
                          ? 'bg-mango text-forest border-mango'
                          : 'bg-slate-700 text-white border-slate-700'
                        : 'bg-slate-50 text-ink/70 border-ink/15'
                    }`}
                  >
                    {p === 'High' ? '🔴 High' : p === 'Medium' ? '🟡 Medium' : '🟢 Normal'}
                  </button>
                ))}
              </div>
            </div>

            {/* Description Textarea */}
            <div>
              <label className="block text-xs font-bold text-ink mb-1.5">
                Detailed Description *
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Please describe what happened, time of incident, amounts involved, or steps to reproduce..."
                rows={4}
                className="w-full bg-slate-50 border border-ink/20 rounded-xl p-2.5 text-xs text-ink outline-none focus:border-forest leading-relaxed"
                required
              />
            </div>

            {/* Partner Info Summary */}
            <div className="bg-slate-50 p-2.5 rounded-xl border border-ink/10 text-[11px] text-ink/60 space-y-0.5">
              <p>👤 Partner: <strong className="text-ink">{user?.displayName?.split('|')[0] || 'Logged Partner'}</strong></p>
              <p>📱 Contact ID: <span className="font-mono text-ink">{user?.uid?.slice(0, 10)}</span></p>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-mango text-forest font-bold rounded-xl py-3 text-sm hover:opacity-90 transition shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isSubmitting ? (
                <>
                  <span className="animate-spin">⏳</span> Submitting Ticket...
                </>
              ) : (
                <>
                  <span>📨</span> Submit Support Ticket
                </>
              )}
            </button>
          </form>
        )}

        {/* TAB 3: MY TICKETS LIST */}
        {activeTab === 'my_tickets' && (
          <div className="space-y-3">
            <div className="flex justify-between items-center px-1">
              <h2 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
                <span>🎫</span> Ticket History
              </h2>
              <button
                onClick={() => setActiveTab('raise')}
                className="text-[11px] font-bold text-forest hover:underline"
              >
                + New Ticket
              </button>
            </div>

            {loadingTickets ? (
              <div className="bg-white rounded-2xl border border-ink/10 p-8 text-center text-xs text-ink/50">
                Loading support tickets...
              </div>
            ) : tickets.length === 0 ? (
              <div className="bg-white rounded-2xl border border-ink/10 p-8 text-center space-y-2">
                <span className="text-3xl block">📭</span>
                <p className="text-xs font-bold text-ink">No Tickets Raised Yet</p>
                <p className="text-[11px] text-ink/50 max-w-xs mx-auto">
                  If you face any issues with payouts, orders, or documents, submit a ticket anytime.
                </p>
                <button
                  onClick={() => setActiveTab('raise')}
                  className="bg-forest text-cream text-xs font-bold px-4 py-2 rounded-xl mt-2"
                >
                  Create Your First Ticket
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {tickets.map((t) => {
                  const isResolved = t.status === 'Resolved'
                  const isInProgress = t.status === 'In Progress'
                  const isOpen = !isResolved && !isInProgress

                  return (
                    <div
                      key={t.id}
                      onClick={() => setSelectedTicket(selectedTicket?.id === t.id ? null : t)}
                      className="bg-white rounded-2xl border border-ink/10 p-4 shadow-xs hover:border-forest/30 transition cursor-pointer space-y-2.5"
                    >
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-ink">
                              {t.ticketNumber || `#${t.id.slice(0, 8)}`}
                            </span>
                            <span className="text-[10px] font-semibold text-ink/60 bg-slate-100 px-2 py-0.5 rounded-md">
                              {t.category}
                            </span>
                          </div>
                          <h3 className="font-bold text-xs text-ink mt-1 leading-snug">
                            {t.subject || 'Support Query'}
                          </h3>
                        </div>

                        {/* Status Badge */}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                            isResolved
                              ? 'bg-green-100 text-green-800'
                              : isInProgress
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-yellow-100 text-yellow-800'
                          }`}
                        >
                          {isResolved ? '✅ Resolved' : isInProgress ? '🔄 In Progress' : '⏳ Open'}
                        </span>
                      </div>

                      <p className="text-[11px] text-ink/70 line-clamp-2 leading-relaxed">
                        {t.description}
                      </p>

                      <div className="flex justify-between items-center text-[10px] text-ink/50 pt-2 border-t border-ink/5">
                        <span>Submitted: {formatDate(t.createdAt)}</span>
                        {t.orderId && <span className="font-mono">Order: {t.orderId}</span>}
                      </div>

                      {/* Expandable Resolution Details */}
                      {selectedTicket?.id === t.id && (
                        <div className="mt-2 pt-2 border-t border-dashed border-ink/15 text-xs bg-slate-50 p-2.5 rounded-xl space-y-2">
                          <div>
                            <p className="text-[10px] uppercase font-bold text-ink/50">Full Description:</p>
                            <p className="text-ink text-xs mt-0.5">{t.description}</p>
                          </div>

                          {t.resolutionNote && (
                            <div className="bg-green-50 p-2 rounded-lg border border-green-200">
                              <p className="text-[10px] uppercase font-bold text-green-900">
                                💬 Resolution Note from FreshTokry Desk:
                              </p>
                              <p className="text-green-800 text-xs mt-0.5">{t.resolutionNote}</p>
                            </div>
                          )}

                          <div className="text-[10px] text-ink/60 flex justify-between">
                            <span>Priority: <strong>{t.priority || 'Normal'}</strong></span>
                            <span>Status: <strong className="text-forest">{t.status}</strong></span>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
