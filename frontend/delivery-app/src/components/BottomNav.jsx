import React from 'react'

export default function BottomNav({ activePage = 'home', onNavigate }) {
  const tabs = [
    { id: 'home', label: 'Home', icon: '🏠' },
    { id: 'earnings', label: 'Earnings', icon: '💰' },
    { id: 'incentives', label: 'Incentives', icon: '🎯' },
    { id: 'wallet', label: 'Wallet', icon: '👛' },
    { id: 'menu', label: 'Menu', icon: '☰' },
  ]

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-ink/10 z-50 shadow-lg">
      <div className="max-w-md mx-auto flex items-center justify-around px-2 py-1">
        {tabs.map((tab) => {
          const isActive = activePage === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => onNavigate && onNavigate(tab.id)}
              className={`flex-1 flex flex-col items-center justify-center py-2 px-1 transition-all duration-150 relative ${
                isActive
                  ? 'text-forest font-bold border-t-2 border-forest -mt-[1px]'
                  : 'text-ink/40 hover:text-ink/70 font-medium'
              }`}
            >
              <span className={`text-xl transition-transform ${isActive ? 'scale-110' : 'scale-100'}`}>
                {tab.icon}
              </span>
              <span className={`text-[10px] mt-0.5 tracking-tight ${isActive ? 'text-forest font-bold' : 'text-ink/60'}`}>
                {tab.label}
              </span>
              {isActive && (
                <span className="w-1 h-1 rounded-full bg-forest mt-0.5" />
              )}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
