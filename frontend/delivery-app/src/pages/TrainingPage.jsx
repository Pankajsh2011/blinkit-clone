import React, { useState, useEffect } from 'react'
import { db } from '../lib/firebase.js'
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

export default function TrainingPage({ user, onNavigate }) {
  // Modules structure
  const initialModules = [
    {
      id: 'delivery_practices',
      title: 'Delivery Best Practices',
      emoji: '🛵',
      desc: 'Master dark store pickup, item verification & fast dispatch protocols.',
      videos: [
        {
          id: 'v1',
          title: 'Order Pickup & Item Verification at Dark Store',
          duration: '3:45',
          youtubeId: 'M7lc1UVf-VE',
          desc: 'Learn how to cross-check packaged items, fragile goods, and dairy products before leaving the store.',
        },
        {
          id: 'v2',
          title: 'Safe Grocery Bag Packing & Thermal Insulation',
          duration: '4:10',
          youtubeId: 'ScMzIvxBSi4',
          desc: 'Techniques for keeping ice cream cold and hot food warm in the FreshTokry thermal carrier.',
        },
        {
          id: 'v3',
          title: 'Smart GPS Route Navigation in Peak Traffic',
          duration: '5:20',
          youtubeId: 'L_LUpnjgPso',
          desc: 'Using Google Maps & Waze shortcuts to avoid congested bottlenecks and achieve 10-minute SLA.',
        },
        {
          id: 'v4',
          title: 'Doorstep Delivery & UPI QR Cash Collection',
          duration: '3:15',
          youtubeId: 'kJQP7kiw5Fk',
          desc: 'Step-by-step guide to generating customer UPI QR codes and verifying instant bank credit.',
        },
      ],
    },
    {
      id: 'customer_handling',
      title: 'Customer Handling & Etiquette',
      emoji: '🤝',
      desc: 'Build positive rider reputation and maximize 5-star customer ratings and tips.',
      videos: [
        {
          id: 'v5',
          title: 'Professional Calling & Doorstep Courtesy',
          duration: '3:30',
          youtubeId: 'ZbZSe6N_BXs',
          desc: 'Polite greetings, respecting customer privacy, and handling special delivery instructions.',
        },
        {
          id: 'v6',
          title: 'Managing Order Delays & Polite Communication',
          duration: '4:05',
          youtubeId: 'fJ9rUzIMcZQ',
          desc: 'What to say when dark store delay occurs and how to keep the customer updated smoothly.',
        },
        {
          id: 'v7',
          title: 'Handling Unreachable Customers & Safe Hub Return',
          duration: '3:50',
          youtubeId: '3JZ_D3ELwOQ',
          desc: 'Standard 3-call SOP and official return workflow when the recipient is not at home.',
        },
      ],
    },
    {
      id: 'safety_guidelines',
      title: 'Road Safety & SOS Protocols',
      emoji: '🛡️',
      desc: 'Essential safety rules for defensive driving, monsoon gear, and breakdown support.',
      videos: [
        {
          id: 'v8',
          title: 'Two-Wheeler Road Safety & Helmet Protocol',
          duration: '4:40',
          youtubeId: 'kXYiU_JCYtU',
          desc: 'Defensive riding habits, mirror checks, maintaining speed limits and mandatory ISI helmets.',
        },
        {
          id: 'v9',
          title: 'Monsoon & Night Riding Essentials',
          duration: '3:10',
          youtubeId: 'RgKAFK5djSk',
          desc: 'Waterproof bag protection, reflective vests, and safe brake handling on wet asphalt.',
        },
        {
          id: 'v10',
          title: 'Emergency Breakdown & Accident SOS Response',
          duration: '3:55',
          youtubeId: 'OPf0YbXqDm0',
          desc: 'Triggering rider SOS assistance, immediate backup dispatch, and insurance claim process.',
        },
      ],
    },
    {
      id: 'app_usage',
      title: 'FreshTokry App Guide',
      emoji: '📱',
      desc: 'Master duty status toggles, shift incentive calculations & ticket raising.',
      videos: [
        {
          id: 'v11',
          title: 'Shift Duty Modes & Accepting Orders',
          duration: '4:20',
          youtubeId: 'JGwWNGJdvx8',
          desc: 'How to switch between Online, Break, and Offline, plus handling multi-order assignments.',
        },
        {
          id: 'v12',
          title: 'Tracking Shift Earnings, Bonuses & Withdrawals',
          duration: '3:40',
          youtubeId: 'e-ORhEE9VVg',
          desc: 'Understanding base pay (₹40), milestone bonuses, weekly bank settlement, and raise tickets.',
        },
      ],
    },
  ]

  // Track watched video IDs in state (and sync with localStorage / Firebase)
  const [watchedVideos, setWatchedVideos] = useState(() => {
    try {
      const saved = localStorage.getItem(`ftk_watched_${user?.uid || 'guest'}`)
      return saved ? JSON.parse(saved) : ['v1', 'v2', 'v5', 'v8', 'v11']
    } catch {
      return ['v1', 'v2', 'v5', 'v8', 'v11']
    }
  })

  const [selectedModuleId, setSelectedModuleId] = useState(null)
  const [activeVideo, setActiveVideo] = useState(null)
  const [filter, setFilter] = useState('all') // 'all' | 'unwatched' | 'completed'

  // Persist watched videos
  useEffect(() => {
    try {
      localStorage.setItem(`ftk_watched_${user?.uid || 'guest'}`, JSON.stringify(watchedVideos))
    } catch (e) {}
  }, [watchedVideos, user])

  // Total videos & progress
  const allVideos = initialModules.flatMap((m) => m.videos)
  const totalVideoCount = allVideos.length
  const watchedCount = allVideos.filter((v) => watchedVideos.includes(v.id)).length
  const overallProgressPct = Math.round((watchedCount / totalVideoCount) * 100)

  function toggleWatched(videoId) {
    setWatchedVideos((prev) => {
      if (prev.includes(videoId)) {
        return prev.filter((id) => id !== videoId)
      } else {
        return [...prev, videoId]
      }
    })
  }

  function getModuleStats(mod) {
    const modTotal = mod.videos.length
    const modWatched = mod.videos.filter((v) => watchedVideos.includes(v.id)).length
    const pct = Math.round((modWatched / modTotal) * 100)
    return { modTotal, modWatched, pct }
  }

  const selectedModule = initialModules.find((m) => m.id === selectedModuleId)

  return (
    <div className="min-h-screen bg-slate-50 font-sans pb-20">
      {/* Header Bar */}
      <header className="bg-forest text-cream px-4 pt-4 pb-6 shadow-md sticky top-0 z-20">
        <div className="max-w-md mx-auto">
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={() => {
                if (activeVideo) {
                  setActiveVideo(null)
                } else if (selectedModuleId) {
                  setSelectedModuleId(null)
                } else if (onNavigate) {
                  onNavigate('menu')
                } else {
                  window.history.back()
                }
              }}
              className="flex items-center gap-1.5 text-cream/90 hover:text-cream bg-cream/10 hover:bg-cream/20 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
            >
              <span>←</span> {activeVideo ? 'Back to Videos' : selectedModuleId ? 'All Modules' : 'Back'}
            </button>
            <div className="text-center">
              <h1 className="font-display font-bold text-lg text-cream">Captain Academy</h1>
              <p className="text-[10px] text-cream/70">Training & Skill Development</p>
            </div>
            <div className="w-16 flex justify-end">
              <span className="text-[10px] bg-mango text-forest font-bold px-2 py-0.5 rounded-full">
                {overallProgressPct}% Done
              </span>
            </div>
          </div>

          {/* Overall Academy Progress Bar */}
          <div className="bg-cream/15 p-3 rounded-xl space-y-1.5">
            <div className="flex justify-between text-xs font-bold text-cream">
              <span>Overall Academy Progress</span>
              <span className="text-mango">{watchedCount} of {totalVideoCount} Completed</span>
            </div>
            <div className="w-full bg-cream/20 rounded-full h-2 overflow-hidden">
              <div
                className="bg-mango h-full rounded-full transition-all duration-500"
                style={{ width: `${overallProgressPct}%` }}
              />
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-md mx-auto px-4 py-4 space-y-4">
        {/* ACTIVE VIDEO PLAYER MODAL / EMBED VIEW */}
        {activeVideo && (
          <div className="bg-white rounded-2xl border border-ink/10 overflow-hidden shadow-md space-y-3">
            {/* Video Player Embed */}
            <div className="relative aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${activeVideo.youtubeId}?autoplay=1&rel=0`}
                title={activeVideo.title}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              />
            </div>

            <div className="p-4 space-y-3">
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="text-[10px] font-bold text-forest bg-forest/10 px-2 py-0.5 rounded-full">
                    ⏱️ {activeVideo.duration} mins
                  </span>
                  <h2 className="font-display font-bold text-base text-ink mt-1.5 leading-snug">
                    {activeVideo.title}
                  </h2>
                </div>
                <button
                  onClick={() => toggleWatched(activeVideo.id)}
                  className={`text-xs font-bold px-3 py-2 rounded-xl transition shadow-xs flex items-center gap-1.5 shrink-0 ${
                    watchedVideos.includes(activeVideo.id)
                      ? 'bg-green-100 text-green-800 border border-green-300'
                      : 'bg-mango text-forest'
                  }`}
                >
                  <span>{watchedVideos.includes(activeVideo.id) ? '✓ Watched' : 'Mark Watched'}</span>
                </button>
              </div>

              <p className="text-xs text-ink/70 leading-relaxed bg-slate-50 p-3 rounded-xl border border-ink/5">
                {activeVideo.desc}
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  onClick={() => setActiveVideo(null)}
                  className="flex-1 bg-slate-100 hover:bg-slate-200 text-ink font-bold py-2.5 rounded-xl text-xs transition"
                >
                  Close Player
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Certificate Badge Banner when 100% completed */}
        {overallProgressPct === 100 && (
          <div className="bg-gradient-to-r from-amber-500 to-yellow-600 text-white rounded-2xl p-4 shadow-sm flex items-center justify-between">
            <div className="flex items-center gap-3">
              <span className="text-3xl">🏅</span>
              <div>
                <h3 className="font-display font-bold text-sm">Certified FreshTokry Captain!</h3>
                <p className="text-[11px] text-amber-100">All training modules completed. Badge activated on your profile.</p>
              </div>
            </div>
            <span className="text-xs font-bold bg-white text-amber-900 px-3 py-1.5 rounded-xl shadow-xs shrink-0">
              Verified ✓
            </span>
          </div>
        )}

        {/* MODULE DETAILS VIEW (When a module is clicked) */}
        {selectedModule ? (
          <div className="space-y-3">
            {/* Module Hero Header */}
            <div className="bg-white rounded-2xl border border-ink/10 p-4 shadow-xs">
              <div className="flex justify-between items-start">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-forest/10 flex items-center justify-center text-2xl">
                    {selectedModule.emoji}
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-base text-ink">
                      {selectedModule.title}
                    </h2>
                    <p className="text-[11px] text-ink/60">{selectedModule.videos.length} interactive video lessons</p>
                  </div>
                </div>
                <button
                  onClick={() => setSelectedModuleId(null)}
                  className="text-xs text-forest font-bold hover:underline"
                >
                  Change Module
                </button>
              </div>
              <p className="text-xs text-ink/70 mt-2.5 leading-relaxed">{selectedModule.desc}</p>
            </div>

            {/* Video List inside Selected Module */}
            <div className="space-y-2">
              <h3 className="font-display font-bold text-xs text-ink/70 uppercase tracking-wider px-1">
                Lessons in this module
              </h3>

              {selectedModule.videos.map((vid, idx) => {
                const isWatched = watchedVideos.includes(vid.id)
                const isCurrentlyPlaying = activeVideo?.id === vid.id

                return (
                  <div
                    key={vid.id}
                    className={`bg-white rounded-2xl border p-3.5 transition shadow-xs flex items-center justify-between gap-3 ${
                      isCurrentlyPlaying
                        ? 'border-forest ring-1 ring-forest'
                        : isWatched
                        ? 'border-green-200 bg-green-50/20'
                        : 'border-ink/10 hover:border-ink/20'
                    }`}
                  >
                    <div
                      onClick={() => setActiveVideo(vid)}
                      className="flex items-center gap-3 flex-1 cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-forest text-cream flex items-center justify-center text-sm font-bold shrink-0 relative">
                        {isWatched ? '✓' : idx + 1}
                        <span className="absolute -bottom-1 -right-1 text-[10px]">▶</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <h4 className="font-bold text-xs text-ink truncate leading-snug">
                          {vid.title}
                        </h4>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[10px] text-ink/50">⏱️ {vid.duration} mins</span>
                          {isWatched && (
                            <span className="text-[9px] font-bold text-green-700 bg-green-100 px-1.5 py-0.2 rounded">
                              Watched
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setActiveVideo(vid)}
                        className="bg-forest text-cream text-[11px] font-bold px-2.5 py-1.5 rounded-lg hover:opacity-90 transition"
                      >
                        Play ▶
                      </button>
                      <button
                        onClick={() => toggleWatched(vid.id)}
                        title={isWatched ? 'Mark as unwatched' : 'Mark as watched'}
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold border ${
                          isWatched
                            ? 'bg-green-600 text-white border-green-600'
                            : 'bg-white text-ink/40 border-ink/20'
                        }`}
                      >
                        {isWatched ? '✓' : '○'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        ) : (
          /* MODULES GRID (Default View) */
          <div className="space-y-4">
            <div className="flex justify-between items-center px-1">
              <div>
                <h2 className="font-display font-bold text-sm text-ink flex items-center gap-1.5">
                  <span>📖</span> Training Modules
                </h2>
                <p className="text-[10px] text-ink/50">Complete lessons to earn Captain certification</p>
              </div>
              <span className="text-[10px] text-ink/60 font-semibold bg-slate-200 px-2 py-0.5 rounded-full">
                4 Modules
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3">
              {initialModules.map((mod) => {
                const { modTotal, modWatched, pct } = getModuleStats(mod)
                const isComplete = pct === 100

                return (
                  <div
                    key={mod.id}
                    onClick={() => setSelectedModuleId(mod.id)}
                    className="bg-white rounded-2xl border border-ink/10 p-4 shadow-sm hover:border-forest/40 transition cursor-pointer space-y-3"
                  >
                    <div className="flex justify-between items-start gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-forest/10 flex items-center justify-center text-2xl shrink-0">
                          {mod.emoji}
                        </div>
                        <div>
                          <h3 className="font-display font-bold text-sm text-ink leading-snug">
                            {mod.title}
                          </h3>
                          <p className="text-[11px] text-ink/50">{modTotal} videos • Avg 15 mins</p>
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          isComplete
                            ? 'bg-green-100 text-green-800'
                            : 'bg-mango/20 text-forest'
                        }`}
                      >
                        {isComplete ? '✅ Complete' : `${pct}% Done`}
                      </span>
                    </div>

                    <p className="text-xs text-ink/70 leading-relaxed">{mod.desc}</p>

                    {/* Module Progress Bar */}
                    <div className="space-y-1 pt-1 border-t border-ink/5">
                      <div className="flex justify-between text-[10px] font-bold text-ink/60">
                        <span>Lessons Completed</span>
                        <span>{modWatched}/{modTotal}</span>
                      </div>
                      <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isComplete ? 'bg-green-600' : 'bg-forest'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Quick Tips Footer Card */}
            <div className="bg-cream rounded-2xl p-4 border border-ink/10 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">💡</span>
                <h4 className="font-display font-bold text-xs text-ink">Why complete Academy training?</h4>
              </div>
              <ul className="text-[11px] text-ink/70 space-y-1.5 pl-4 list-disc">
                <li>Higher order assignment priority during peak lunch/dinner rush.</li>
                <li>Qualify for Gold & Platinum Captain Tier bonus multiplier.</li>
                <li>Zero penalty protection during bad weather shifts.</li>
              </ul>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
