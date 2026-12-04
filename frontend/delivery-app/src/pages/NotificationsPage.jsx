import React, { useState } from 'react'

export default function NotificationsPage({ user, onNavigate }) {
  const [filter, setFilter] = useState('all') // 'all' | 'unread' | 'earnings' | 'orders'

  const [notifications, setNotifications] = useState([
    {
      id: 'notif_1',
      type: 'bonus',
      category: 'earnings',
      icon: '🎉',
      title: 'Bonus Earned!',
      message: 'You earned ₹100 bonus for completing 10 peak hour deliveries today!',
      time: '2 hours ago',
      unread: true,
      actionPage: 'earnings',
      actionLabel: 'View Earnings',
    },
    {
      id: 'notif_2',
      type: 'order',
      category: 'orders',
      icon: '📦',
      title: 'New Order Assigned',
      message: 'New order assigned #abc123 from Malviya Nagar Dark Store. Pickup SLA: 7 mins.',
      time: '5 hours ago',
      unread: true,
      actionPage: 'home',
      actionLabel: 'View Task',
    },
    {
      id: 'notif_3',
      type: 'penalty',
      category: 'orders',
      icon: '⚠️',
      title: 'Late Delivery Penalty',
      message: 'Late delivery penalty: -₹20 applied on order #FT-9821. You can raise a dispute in Penalty audit.',
      time: '1 day ago',
      unread: false,
      actionPage: 'penalty',
      actionLabel: 'View Penalty',
    },
    {
      id: 'notif_4',
      type: 'incentive',
      category: 'earnings',
      icon: '🎯',
      title: 'Weekly Target Milestone Achieved!',
      message: 'Weekly target achieved! ₹500 bonus credited directly to your payout wallet balance.',
      time: '2 days ago',
      unread: false,
      actionPage: 'incentives',
      actionLabel: 'View Incentives',
    },
    {
      id: 'notif_5',
      type: 'system',
      category: 'system',
      icon: '📢',
      title: 'App Update Available',
      message: 'FreshTokry Partner App v2.4 is live with faster GPS routing and instant battery saver mode.',
      time: '3 days ago',
      unread: false,
      actionPage: null,
      actionLabel: null,
    },
    {
      id: 'notif_6',
      type: 'shield',
      category: 'system',
      icon: '🛡️',
      title: 'Insurance Policy Renewed',
      message: 'Your monthly FreshTokry Rider Shield coverage has been successfully renewed for September 2026.',
      time: '4 days ago',
      unread: false,
      actionPage: 'insurance',
      actionLabel: 'View Insurance',
    },
  ])

  const unreadCount = notifications.filter((n) => n.unread).length

  function handleMarkAllAsRead() {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))
  }

  function handleToggleRead(id) {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, unread: !n.unread } : n))
    )
  }

  function handleNotificationClick(item) {
    // Mark as read
    if (item.unread) {
      handleToggleRead(item.id)
    }
    // Navigate if action page exists
    if (item.actionPage && onNavigate) {
      onNavigate(item.actionPage)
    }
  }

  function handleDeleteNotification(e, id) {
    e.stopPropagation()
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }

  const filteredNotifications = notifications.filter((n) => {
    if (filter === 'unread') return n.unread
    if (filter === 'earnings') return n.category === 'earnings'
    if (filter === 'orders') return n.category === 'orders'
    return true
  })

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-24">
      {/* Top Header */}
      <header className="bg-forest text-cream sticky top-0 z-40 px-4 py-4 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => onNavigate && onNavigate('menu')}
              className="w-9 h-9 rounded-full bg-cream/10 hover:bg-cream/20 flex items-center justify-center text-lg transition-colors"
              aria-label="Back to Menu"
            >
              ←
            </button>
            <div>
              <h1 className="font-display text-lg font-bold">Notifications</h1>
              <p className="text-[11px] text-cream/70">Updates, Orders & Bonus Alerts</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <span className="text-2xl">🔔</span>
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-mango text-forest text-[10px] font-black flex items-center justify-center shadow-sm">
                  {unreadCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* Quick Actions & Unread Header Bar */}
        <div className="flex justify-between items-center bg-white p-3 rounded-2xl border border-ink/10 shadow-sm text-xs">
          <div className="flex items-center gap-2">
            <span className="font-bold text-ink">
              {unreadCount > 0 ? `${unreadCount} Unread Alert${unreadCount > 1 ? 's' : ''}` : 'All caught up!'}
            </span>
          </div>

          {unreadCount > 0 ? (
            <button
              onClick={handleMarkAllAsRead}
              className="font-bold text-forest hover:text-mango text-xs flex items-center gap-1 transition-colors"
            >
              <span>✓✓</span> Mark all as read
            </button>
          ) : (
            <span className="text-[11px] text-green-700 font-semibold">✓ Everything read</span>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex bg-slate-200/70 p-1 rounded-xl gap-1">
          {[
            { id: 'all', label: 'All' },
            { id: 'unread', label: `Unread (${unreadCount})` },
            { id: 'earnings', label: '💰 Earnings' },
            { id: 'orders', label: '📦 Orders' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold transition-colors text-center ${
                filter === tab.id
                  ? 'bg-white text-forest shadow-sm'
                  : 'text-ink/60 hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Notifications List */}
        <div className="space-y-2.5">
          {filteredNotifications.map((notif) => (
            <div
              key={notif.id}
              onClick={() => handleNotificationClick(notif)}
              className={`rounded-2xl border p-4 shadow-sm transition-all cursor-pointer relative ${
                notif.unread
                  ? 'bg-white border-forest/30 ring-1 ring-forest/10'
                  : 'bg-white/80 border-ink/10 opacity-90'
              }`}
            >
              {/* Blue Unread Dot */}
              {notif.unread && (
                <span className="absolute top-3.5 right-3.5 w-2.5 h-2.5 rounded-full bg-forest animate-pulse" />
              )}

              <div className="flex items-start gap-3">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl shrink-0 ${
                    notif.unread ? 'bg-forest/10 text-forest' : 'bg-slate-100 text-ink/70'
                  }`}
                >
                  {notif.icon}
                </div>

                <div className="flex-1 min-w-0 pr-4">
                  <div className="flex items-baseline justify-between gap-1">
                    <h3 className={`text-xs font-bold ${notif.unread ? 'text-ink' : 'text-ink/80'}`}>
                      {notif.title}
                    </h3>
                  </div>

                  <p className="text-xs text-ink/70 mt-1 leading-relaxed">{notif.message}</p>

                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-ink/5 text-[11px]">
                    <span className="text-ink/40 font-medium">{notif.time}</span>

                    <div className="flex items-center gap-3">
                      {notif.actionLabel && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation()
                            if (notif.actionPage && onNavigate) onNavigate(notif.actionPage)
                          }}
                          className="font-bold text-forest hover:text-mango transition-colors"
                        >
                          {notif.actionLabel} →
                        </button>
                      )}

                      <button
                        onClick={(e) => handleDeleteNotification(e, notif.id)}
                        className="text-ink/30 hover:text-red-500 text-xs transition-colors"
                        title="Delete notification"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}

          {filteredNotifications.length === 0 && (
            <div className="bg-white rounded-2xl border border-ink/10 p-8 text-center shadow-sm">
              <span className="text-4xl block mb-2">📭</span>
              <p className="font-bold text-ink text-sm">No Notifications Found</p>
              <p className="text-xs text-ink/50 mt-1">
                You have no active alerts under this filter right now.
              </p>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
