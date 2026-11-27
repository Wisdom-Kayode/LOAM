import React, { useState } from 'react'
import type { Profile } from './types'

interface LandingPageProps {
  profile: Profile
  onToggleTheme: () => void
  onEnterApp: (isGuest: boolean, user?: { name: string; email: string }) => void
}

export const LandingPage: React.FC<LandingPageProps> = ({
  profile,
  onToggleTheme,
  onEnterApp,
}) => {
  const [showAuthModal, setShowAuthModal] = useState(false)
  const [authEmail, setAuthEmail] = useState('')
  const [authName, setAuthName] = useState('')
  const [activePreviewTab, setActivePreviewTab] = useState<'pipeline' | 'calendar' | 'ai'>('pipeline')
  const [activeStageStep, setActiveStageStep] = useState<number>(0)

  const handleQuickLaunch = () => {
    onEnterApp(true)
  }

  const handleAuthSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const name = authName.trim() || (authEmail ? authEmail.split('@')[0] : 'Creator')
    const email = authEmail.trim() || 'creator@seedspace.app'
    onEnterApp(false, { name, email })
  }

  const pipelineStages = [
    {
      stage: 'Seed',
      emoji: '🌱',
      tagline: 'Instant Capture',
      desc: 'Record voice memos or speak to text when inspiration strikes on the road, at gym, or in bed. Never lose a fleeting spark again.',
      features: ['Live speech-to-text transcription', 'Raw audio recording preservation', 'Multi-language voice notes', 'Swipe-to-prioritize gestures'],
      previewTitle: 'Voice Note: 3 retention hooks for tech tutorials',
      previewMeta: 'Recorded 2h ago · Audio Memo (0:42)',
      previewBadge: 'Seed 🌱',
      badgeColor: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800',
    },
    {
      stage: 'Sprout',
      emoji: '🌿',
      tagline: 'Angle & Research',
      desc: 'Nurture raw sparks with angles, audience pain points, reference links, and key hypotheses before writing a single sentence.',
      features: ['Structured research notes', 'Multi-platform tag classification', 'Resurfaced evergreen seeds', 'Visual card kanban'],
      previewTitle: 'How to build in public without losing your sanity',
      previewMeta: 'Angle: Contrarian take against hustle culture · 3 links',
      previewBadge: 'Sprout 🌿',
      badgeColor: 'bg-teal-100 dark:bg-teal-950 text-teal-800 dark:text-teal-300 border-teal-300 dark:border-teal-800',
    },
    {
      stage: 'Script',
      emoji: '📜',
      tagline: 'Drafting & Storyboarding',
      desc: 'Flesh out full video scripts, carousel slides, or X threads. Bring in Studio AI to test 5 hook variations and generate shot lists.',
      features: ['Hook variation generator', 'Timestamped video shot lists', 'Studio AI direct priming', 'Distraction-free script view'],
      previewTitle: 'Full YouTube Script: Zero to 10k Followers System',
      previewMeta: 'Hook: "Stop posting daily..." · 840 words · 4:12 est.',
      previewBadge: 'Script 📜',
      badgeColor: 'bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-800',
    },
    {
      stage: 'Post',
      emoji: '🚀',
      tagline: 'Scheduled & Fulfilled',
      desc: 'Lock in publication dates on the Visual Urgency Calendar. Streaks are rewarded strictly when posts are published, not just for opening the app.',
      features: ['Color-coded 48h urgency alerts', 'Schedule Ledger with edge accents', 'True output-based streak engine', 'Streak freeze protection'],
      previewTitle: 'Why Solo Creators Outperform 10-Person Agencies',
      previewMeta: 'Scheduled for YouTube & X · Tomorrow 10:00 AM',
      previewBadge: 'Due Tomorrow',
      badgeColor: 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800',
    },
  ]

  return (
    <div className="min-h-screen bg-[#FAF9F6] dark:bg-[#121412] text-[#1B1C1A] dark:text-[#E3E2DF] font-sans antialiased selection:bg-emerald-500 selection:text-white transition-colors duration-200">
      {/* Top Banner */}
      <div className="bg-emerald-900 text-emerald-100 px-4 py-2.5 text-center text-xs sm:text-sm font-medium flex items-center justify-center gap-2">
        <span className="bg-emerald-700/80 text-white px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider">
          v1.1 Update
        </span>
        <span>Voice memos, scheduled urgency calendar & Studio AI are now live.</span>
        <button
          onClick={handleQuickLaunch}
          className="underline font-semibold hover:text-white ml-1 inline-flex items-center gap-1 cursor-pointer"
        >
          Try Demo Studio →
        </button>
      </div>

      {/* Navigation Bar */}
      <header className="sticky top-0 z-40 backdrop-blur-md bg-[#FAF9F6]/85 dark:bg-[#121412]/85 border-b border-[#E3E2DF] dark:border-[#292A28]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          {/* Brand Logo */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#3B523F] to-[#526A56] dark:from-[#B3CDB5] dark:to-[#8C5446] flex items-center justify-center text-white dark:text-[#121412] shadow-sm font-serif font-bold text-xl">
              🌱
            </div>
            <div>
              <span className="font-serif font-bold text-xl tracking-tight text-[#1B1C1A] dark:text-[#FAF9F6]">
                SeedSpace
              </span>
              <span className="ml-1.5 text-[10px] font-bold uppercase tracking-widest px-1.5 py-0.5 rounded bg-[#E9E8E5] dark:bg-[#292A28] text-[#576157] dark:text-[#BFC9BE]">
                Studio
              </span>
            </div>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#576157] dark:text-[#BFC9BE]">
            <a href="#pipeline" className="hover:text-[#1B1C1A] dark:hover:text-white transition-colors">
              The 4 Stages
            </a>
            <a href="#voice" className="hover:text-[#1B1C1A] dark:hover:text-white transition-colors">
              Voice Memos
            </a>
            <a href="#calendar" className="hover:text-[#1B1C1A] dark:hover:text-white transition-colors">
              Urgency Calendar
            </a>
            <a href="#studio-ai" className="hover:text-[#1B1C1A] dark:hover:text-white transition-colors">
              Studio AI
            </a>
            <a href="#streaks" className="hover:text-[#1B1C1A] dark:hover:text-white transition-colors">
              Streaks
            </a>
          </nav>

          {/* Action CTAs */}
          <div className="flex items-center gap-3">
            {/* Theme Toggle */}
            <button
              onClick={onToggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-[#576157] dark:text-[#BFC9BE] hover:bg-[#E9E8E5] dark:hover:bg-[#292A28] transition-colors"
            >
              {profile.dark ? (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
                </svg>
              ) : (
                <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
                </svg>
              )}
            </button>

            {/* Sign In Button */}
            <button
              onClick={() => setShowAuthModal(true)}
              className="text-sm font-medium px-3.5 py-2 rounded-lg hover:bg-[#E9E8E5] dark:hover:bg-[#292A28] text-[#1B1C1A] dark:text-[#E3E2DF] transition-colors"
            >
              Sign In
            </button>

            {/* Launch Studio Primary CTA */}
            <button
              onClick={handleQuickLaunch}
              className="inline-flex items-center gap-2 text-sm font-semibold px-4 py-2 rounded-lg bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] hover:bg-[#2d3f30] dark:hover:bg-[#9cb69e] shadow-sm transition-all transform hover:-translate-y-0.5 cursor-pointer"
            >
              <span>Launch Studio</span>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden pt-12 pb-20 sm:pt-20 sm:pb-28">
        {/* Ambient Gradient Glows */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[350px] bg-gradient-to-tr from-emerald-500/15 via-teal-500/10 to-amber-500/10 blur-3xl -z-10 pointer-events-none rounded-full" />

        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          {/* Announcement Badge */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E9E8E5] dark:bg-[#292A28] border border-[#DFE4DC] dark:border-[#434842] text-xs font-semibold text-[#3B523F] dark:text-[#B3CDB5] mb-6 shadow-xs">
            <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>Built for Creators Who Think in Voice & Publish with Discipline</span>
          </div>

          {/* Hero Main Headline */}
          <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-[#1B1C1A] dark:text-[#FAF9F6] leading-[1.08] mb-6">
            From raw spark to <br className="hidden sm:inline" />
            <span className="italic font-serif bg-gradient-to-r from-[#3B523F] via-[#526A56] to-[#8A6D3B] dark:from-[#B3CDB5] dark:via-[#CEE9D0] dark:to-[#E9BBC1] bg-clip-text text-transparent">
              published post.
            </span>
          </h1>

          {/* Subtitle */}
          <p className="max-w-2xl mx-auto text-base sm:text-xl text-[#576157] dark:text-[#BFC9BE] leading-relaxed mb-10">
            The creator workspace that captures fleeting voice notes anywhere, cultivates raw thoughts across a disciplined 4-stage pipeline, and keeps your publishing streak alive.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4 mb-12">
            <button
              onClick={handleQuickLaunch}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] font-semibold text-base shadow-lg shadow-[#3B523F]/20 hover:shadow-xl hover:bg-[#2d3f30] dark:hover:bg-[#9cb69e] transition-all transform hover:-translate-y-0.5 cursor-pointer"
            >
              <span>Launch Studio (Instant Demo)</span>
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7l5 5m0 0l-5 5m5-5H6" />
              </svg>
            </button>

            <a
              href="#pipeline"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white dark:bg-[#1F201E] border border-[#DFE4DC] dark:border-[#434842] text-[#1B1C1A] dark:text-[#E3E2DF] font-semibold text-base hover:bg-[#F5F3F0] dark:hover:bg-[#292A28] shadow-xs transition-all cursor-pointer"
            >
              <span>See How It Works</span>
              <svg className="w-4 h-4 text-[#737972]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </a>
          </div>

          {/* Proof Badges */}
          <div className="flex flex-wrap items-center justify-center gap-y-2 gap-x-6 text-xs text-[#737972] dark:text-[#8D928B] font-medium">
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              No credit card required
            </span>
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Installable PWA (Offline-Ready)
            </span>
            <span className="flex items-center gap-1.5">
              <svg className="w-4 h-4 text-emerald-600 dark:text-emerald-400" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
              </svg>
              Live Speech-to-Text & Audio Notes
            </span>
          </div>

          {/* Interactive Hero Product Mockup */}
          <div className="mt-14 relative max-w-4xl mx-auto rounded-2xl p-2 sm:p-4 bg-gradient-to-b from-[#DFE4DC] to-[#FAF9F6] dark:from-[#292A28] dark:to-[#121412] border border-[#DFE4DC] dark:border-[#434842] shadow-2xl">
            {/* Mockup Top Window Bar */}
            <div className="bg-[#EFEEEA] dark:bg-[#1F201E] rounded-xl px-4 py-3 flex items-center justify-between border-b border-[#E3E2DF] dark:border-[#292A28]">
              <div className="flex items-center gap-2">
                <div className="w-3 h-3 rounded-full bg-red-400" />
                <div className="w-3 h-3 rounded-full bg-amber-400" />
                <div className="w-3 h-3 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs font-mono font-medium text-[#737972] dark:text-[#8D928B] hidden sm:inline">
                  seedspace.app/studio · live preview
                </span>
              </div>

              {/* Mockup Interactive Navigation Switcher */}
              <div className="flex items-center gap-1 bg-[#E3E2DF] dark:bg-[#121412] p-1 rounded-lg text-xs font-semibold">
                <button
                  onClick={() => setActivePreviewTab('pipeline')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    activePreviewTab === 'pipeline'
                      ? 'bg-white dark:bg-[#292A28] text-[#1B1C1A] dark:text-white shadow-xs'
                      : 'text-[#576157] dark:text-[#8D928B]'
                  }`}
                >
                  🌱 Ideas Pipeline
                </button>
                <button
                  onClick={() => setActivePreviewTab('calendar')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    activePreviewTab === 'calendar'
                      ? 'bg-white dark:bg-[#292A28] text-[#1B1C1A] dark:text-white shadow-xs'
                      : 'text-[#576157] dark:text-[#8D928B]'
                  }`}
                >
                  📅 Urgency Ledger
                </button>
                <button
                  onClick={() => setActivePreviewTab('ai')}
                  className={`px-3 py-1 rounded-md transition-colors ${
                    activePreviewTab === 'ai'
                      ? 'bg-white dark:bg-[#292A28] text-[#1B1C1A] dark:text-white shadow-xs'
                      : 'text-[#576157] dark:text-[#8D928B]'
                  }`}
                >
                  ✨ Studio AI
                </button>
              </div>
            </div>

            {/* Mockup Dynamic Content Area */}
            <div className="bg-white dark:bg-[#191B19] rounded-b-xl p-4 sm:p-6 text-left min-h-[380px] flex flex-col justify-between">
              {activePreviewTab === 'pipeline' && (
                <div>
                  {/* Status Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-4 border-b border-[#EFEEEA] dark:border-[#292A28]">
                    <div className="flex items-center gap-2">
                      <span className="font-serif font-bold text-lg text-[#1B1C1A] dark:text-[#FAF9F6]">
                        Idea Pipeline
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-semibold">
                        7 Active Cards
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      <span className="px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-medium flex items-center gap-1.5 border border-amber-200 dark:border-amber-900">
                        <span className="w-2 h-2 rounded-full bg-amber-500" />
                        2 Posts Due Today
                      </span>
                      <span className="px-2.5 py-1 rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 font-medium flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-900">
                        🔥 12-Day Scheduled Streak
                      </span>
                    </div>
                  </div>

                  {/* Kanban Columns Preview */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    {/* Seed Column */}
                    <div className="bg-[#FAF9F6] dark:bg-[#121412] p-3 rounded-xl border border-[#EFEEEA] dark:border-[#292A28]">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 mb-2.5">
                        <span>🌱 Seed (3)</span>
                        <span className="text-[10px] bg-emerald-100 dark:bg-emerald-900/60 px-1.5 py-0.5 rounded">Audio</span>
                      </div>
                      <div className="bg-white dark:bg-[#1E201E] p-3 rounded-lg border border-[#DFE4DC] dark:border-[#383A38] shadow-xs space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                          <span>Voice Memo (0:38)</span>
                        </div>
                        <p className="text-xs font-medium line-clamp-2 text-[#1B1C1A] dark:text-[#E3E2DF]">
                          "Why solo creators are outpacing full media agencies in 2026..."
                        </p>
                        {/* Audio wave representation */}
                        <div className="flex items-center gap-1 h-3 pt-1">
                          {[40, 70, 95, 60, 30, 85, 100, 75, 45, 65, 90, 50, 80].map((h, i) => (
                            <div
                              key={i}
                              style={{ height: `${h}%` }}
                              className="w-1 bg-emerald-500/80 rounded-full"
                            />
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Sprout Column */}
                    <div className="bg-[#FAF9F6] dark:bg-[#121412] p-3 rounded-xl border border-[#EFEEEA] dark:border-[#292A28]">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400 mb-2.5">
                        <span>🌿 Sprout (1)</span>
                      </div>
                      <div className="bg-white dark:bg-[#1E201E] p-3 rounded-lg border border-[#DFE4DC] dark:border-[#383A38] shadow-xs space-y-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300">
                          Angle Drafted
                        </span>
                        <p className="text-xs font-medium text-[#1B1C1A] dark:text-[#E3E2DF]">
                          The 3 cognitive traps that kill creators before 10k subscribers
                        </p>
                        <div className="flex gap-1">
                          <span className="text-[10px] text-[#737972] dark:text-[#8D928B]">#YouTube</span>
                          <span className="text-[10px] text-[#737972] dark:text-[#8D928B]">#Psychology</span>
                        </div>
                      </div>
                    </div>

                    {/* Script Column */}
                    <div className="bg-[#FAF9F6] dark:bg-[#121412] p-3 rounded-xl border border-[#EFEEEA] dark:border-[#292A28]">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-2.5">
                        <span>📜 Script (1)</span>
                      </div>
                      <div className="bg-white dark:bg-[#1E201E] p-3 rounded-lg border border-[#DFE4DC] dark:border-[#383A38] shadow-xs space-y-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                          Ready to Record
                        </span>
                        <p className="text-xs font-medium text-[#1B1C1A] dark:text-[#E3E2DF]">
                          Full Hook + Shotlist: My $0 Minimalist Recording Gear
                        </p>
                        <div className="text-[11px] text-[#576157] dark:text-[#BFC9BE] font-mono">
                          ⏱️ 3:45 est. runtime
                        </div>
                      </div>
                    </div>

                    {/* Post Column */}
                    <div className="bg-[#FAF9F6] dark:bg-[#121412] p-3 rounded-xl border border-[#EFEEEA] dark:border-[#292A28]">
                      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400 mb-2.5">
                        <span>🚀 Post (2)</span>
                        <span className="text-[10px] bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-200 px-1.5 py-0.5 rounded font-semibold">
                          Scheduled
                        </span>
                      </div>
                      <div className="bg-white dark:bg-[#1E201E] p-3 rounded-lg border-l-4 border-l-amber-500 border border-[#DFE4DC] dark:border-[#383A38] shadow-xs space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                            Due Today
                          </span>
                          <span className="text-[11px] text-[#737972] dark:text-[#8D928B]">6:00 PM</span>
                        </div>
                        <p className="text-xs font-semibold text-[#1B1C1A] dark:text-[#E3E2DF]">
                          Breakdown: How to turn 1 voice memo into 4 content assets
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activePreviewTab === 'calendar' && (
                <div>
                  <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#EFEEEA] dark:border-[#292A28]">
                    <div className="flex items-center gap-2">
                      <span className="font-serif font-bold text-lg text-[#1B1C1A] dark:text-[#FAF9F6]">
                        Schedule Ledger & Urgency Matrix
                      </span>
                    </div>
                    {/* Urgency Legend */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="flex items-center gap-1 font-medium text-amber-600 dark:text-amber-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Due Today
                      </span>
                      <span className="flex items-center gap-1 font-medium text-yellow-600 dark:text-yellow-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" /> Approaching (48h)
                      </span>
                      <span className="flex items-center gap-1 font-medium text-red-600 dark:text-red-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-500" /> Missed
                      </span>
                      <span className="flex items-center gap-1 font-medium text-emerald-600 dark:text-emerald-400">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Posted
                      </span>
                    </div>
                  </div>

                  {/* Ledger Cards */}
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121412] border-l-4 border-l-amber-500 border border-[#EFEEEA] dark:border-[#292A28] flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300">
                            DUE TODAY · 4:00 PM
                          </span>
                          <span className="text-xs text-[#737972] dark:text-[#8D928B]">YouTube & LinkedIn</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#1B1C1A] dark:text-[#FAF9F6]">
                          The Solo Creator’s Minimalist Production Tech Stack
                        </h4>
                      </div>
                      <span className="text-xs font-semibold px-2.5 py-1 rounded bg-[#E9E8E5] dark:bg-[#292A28]">
                        Publish Now →
                      </span>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121412] border-l-4 border-l-yellow-400 border border-[#EFEEEA] dark:border-[#292A28] flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-yellow-100 dark:bg-yellow-950 text-yellow-800 dark:text-yellow-300">
                            APPROACHING · TOMORROW
                          </span>
                          <span className="text-xs text-[#737972] dark:text-[#8D928B]">TikTok & Reels</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#1B1C1A] dark:text-[#FAF9F6]">
                          Why 90% of Creators Give Up in the 3rd Month
                        </h4>
                      </div>
                      <span className="text-xs text-[#737972] dark:text-[#8D928B]">In Script Stage</span>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF9F6] dark:bg-[#121412] border-l-4 border-l-emerald-500 border border-[#EFEEEA] dark:border-[#292A28] flex items-center justify-between">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                            POSTED · STREAK SECURED
                          </span>
                          <span className="text-xs text-[#737972] dark:text-[#8D928B]">Yesterday</span>
                        </div>
                        <h4 className="text-sm font-semibold text-[#1B1C1A] dark:text-[#FAF9F6]">
                          How to Stop Overthinking and Publish Imperfect Work
                        </h4>
                      </div>
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold">✓ Logged</span>
                    </div>
                  </div>
                </div>
              )}

              {activePreviewTab === 'ai' && (
                <div>
                  <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#EFEEEA] dark:border-[#292A28]">
                    <div className="flex items-center gap-2">
                      <span className="font-serif font-bold text-lg text-[#1B1C1A] dark:text-[#FAF9F6]">
                        Studio AI Creative Co-Pilot
                      </span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 font-semibold">
                        Context: "Solo Creator Tech Stack"
                      </span>
                    </div>
                    <span className="text-xs text-[#737972] dark:text-[#8D928B]">3 Saved Sessions</span>
                  </div>

                  <div className="space-y-3">
                    <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/60 text-xs text-[#1B1C1A] dark:text-[#E3E2DF]">
                      <div className="flex items-center gap-2 font-bold text-indigo-800 dark:text-indigo-300 mb-1.5">
                        <span>✨ Studio AI</span>
                        <span className="font-normal text-[11px] text-[#737972]">Generated 3 Contrarian Hooks:</span>
                      </div>
                      <ol className="list-decimal list-inside space-y-1.5 text-xs">
                        <li><strong>The Contrarian:</strong> "You don't need a $2,000 Sony camera. You need a $15 lav mic and daylight."</li>
                        <li><strong>The Story Loop:</strong> "Last month I almost quit YouTube until I deleted 80% of my editing workflow."</li>
                        <li><strong>The Direct Value:</strong> "Here is every single tool I use to publish 3 videos a week while working 9-to-5."</li>
                      </ol>
                    </div>

                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs text-[#737972] dark:text-[#8D928B]">
                        Click any idea card to inject its notes directly into Studio AI.
                      </span>
                      <button
                        onClick={handleQuickLaunch}
                        className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                      >
                        Try Studio AI Now →
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Bottom Quick Launch Bar inside Mockup */}
              <div className="pt-4 mt-4 border-t border-[#EFEEEA] dark:border-[#292A28] flex items-center justify-between">
                <span className="text-xs text-[#737972] dark:text-[#8D928B]">
                  Works 100% in your browser. Audio notes saved locally.
                </span>
                <button
                  onClick={handleQuickLaunch}
                  className="text-xs font-semibold text-[#3B523F] dark:text-[#B3CDB5] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  Enter Full Workspace →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Metrics & Social Proof Bar */}
      <section className="border-y border-[#E3E2DF] dark:border-[#292A28] bg-white dark:bg-[#161816] py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="font-serif text-3xl sm:text-4xl font-bold text-[#3B523F] dark:text-[#B3CDB5]">
                10,000+
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#576157] dark:text-[#BFC9BE] mt-1">
                Voice Ideas Captured
              </div>
            </div>

            <div>
              <div className="font-serif text-3xl sm:text-4xl font-bold text-[#3B523F] dark:text-[#B3CDB5]">
                4 Stages
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#576157] dark:text-[#BFC9BE] mt-1">
                Disciplined Pipeline
              </div>
            </div>

            <div>
              <div className="font-serif text-3xl sm:text-4xl font-bold text-[#8A6D3B] dark:text-[#E9BBC1]">
                48-Hour
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#576157] dark:text-[#BFC9BE] mt-1">
                Visual Urgency Matrix
              </div>
            </div>

            <div>
              <div className="font-serif text-3xl sm:text-4xl font-bold text-[#8C5446] dark:text-[#E9BBC1]">
                100%
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#576157] dark:text-[#BFC9BE] mt-1">
                True Shipped Streaks
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why Traditional Tools Fail Creators Section */}
      <section className="py-20 sm:py-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[#3B523F] dark:text-[#B3CDB5] mb-3">
            Why Other Tools Break Down
          </h2>
          <h3 className="font-serif text-3xl sm:text-4xl font-bold text-[#1B1C1A] dark:text-[#FAF9F6]">
            Most creators don’t lack ideas.<br />
            They lack a bridge between raw inspiration and publishing.
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {/* Card 1 */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 flex items-center justify-center text-2xl">
              🗑️
            </div>
            <h4 className="font-serif font-bold text-xl text-[#1B1C1A] dark:text-[#FAF9F6]">
              The Notes App "Idea Graveyard"
            </h4>
            <p className="text-sm text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
              You type half-formed thoughts into Apple Notes or Notion. Three weeks later you have 400 orphaned lines with zero context and no clear next step.
            </p>
            <div className="pt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              ✓ SeedSpace Solution: Record raw voice notes with speech-to-text, then drag through 4 progressive stages.
            </div>
          </div>

          {/* Card 2 */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center text-2xl">
              ⏰
            </div>
            <h4 className="font-serif font-bold text-xl text-[#1B1C1A] dark:text-[#FAF9F6]">
              The Posting Day Scramble
            </h4>
            <p className="text-sm text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
              It’s Wednesday 4:00 PM and you promised your audience a video or newsletter. You scramble to think of an idea under stress, publishing rushed work.
            </p>
            <div className="pt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              ✓ SeedSpace Solution: 48-hour color-coded urgency dots keep your pipeline full well before deadline.
            </div>
          </div>

          {/* Card 3 */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-2xl">
              🎭
            </div>
            <h4 className="font-serif font-bold text-xl text-[#1B1C1A] dark:text-[#FAF9F6]">
              Vanity Streak Traps
            </h4>
            <p className="text-sm text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
              Productivity apps give you a "streak" just for opening the app. You feel productive while your actual content output remains completely stalled.
            </p>
            <div className="pt-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              ✓ SeedSpace Solution: Streaks are rewarded solely when scheduled posts are fulfilled and posted.
            </div>
          </div>
        </div>
      </section>

      {/* Feature Deep Dive 1: Voice & Speech Capture */}
      <section id="voice" className="py-20 bg-[#F5F3F0] dark:bg-[#161816] border-y border-[#E3E2DF] dark:border-[#292A28]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
                🎙️ Instant Voice Capture & Dictation
              </div>
              <h3 className="font-serif text-3xl sm:text-5xl font-bold text-[#1B1C1A] dark:text-[#FAF9F6] leading-tight">
                Capture thoughts in seconds.<br />
                In any language. Anywhere.
              </h3>
              <p className="text-base text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
                Inspiration hits while walking, cooking, driving, or in the shower. SeedSpace gives you a 1-tap voice recorder with live Speech-to-Text transcription. Speak freely in whichever language you think in, and listen back when you're ready to write.
              </p>
              <ul className="space-y-3 text-sm text-[#1B1C1A] dark:text-[#E3E2DF]">
                <li className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">✓</span>
                  <span><strong>Live Speech-to-Text:</strong> Real-time browser transcription straight into your idea note.</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">✓</span>
                  <span><strong>Raw Audio Memo Preservation:</strong> Listen to your exact intonation, cadence, and raw thoughts later.</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">✓</span>
                  <span><strong>Multi-Language Friendly:</strong> Dictate in English, French, Swahili, Kinyarwanda, or any tongue.</span>
                </li>
              </ul>
              <div className="pt-2">
                <button
                  onClick={handleQuickLaunch}
                  className="px-6 py-3 rounded-xl bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] font-semibold text-sm shadow-sm hover:bg-[#2d3f30] dark:hover:bg-[#9cb69e] cursor-pointer"
                >
                  Try Voice Capture in Studio →
                </button>
              </div>
            </div>

            {/* Visual Media Card */}
            <div className="relative rounded-2xl overflow-hidden shadow-xl border border-[#DFE4DC] dark:border-[#434842]">
              <img
                src="https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=1200&q=80"
                alt="Creator recording voice memo into microphone"
                className="w-full h-80 sm:h-96 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent p-6 flex flex-col justify-end text-white">
                <div className="flex items-center gap-2 mb-2">
                  <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs uppercase tracking-wider font-bold text-red-300">Recording In Progress</span>
                </div>
                <h4 className="font-serif font-bold text-xl">
                  "Hook idea: How to earn your first \$1,000 as a solo creator..."
                </h4>
                <p className="text-xs text-white/80 mt-1">
                  Transcribed in real time & saved as an audio memo in your Seed bank.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Deep Dive 2: The 4-Stage Lifecycle */}
      <section id="pipeline" className="py-20 sm:py-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <h2 className="text-xs font-bold uppercase tracking-widest text-[#3B523F] dark:text-[#B3CDB5] mb-3">
            The Content Engine
          </h2>
          <h3 className="font-serif text-3xl sm:text-5xl font-bold text-[#1B1C1A] dark:text-[#FAF9F6]">
            The 4-Stage Lifecycle
          </h3>
          <p className="text-base text-[#576157] dark:text-[#BFC9BE] mt-4">
            Every piece of great content passes through four distinct phases. SeedSpace keeps you structured so you always know what to do next.
          </p>
        </div>

        {/* Stepper Navigation */}
        <div className="flex flex-wrap items-center justify-center gap-2 mb-10">
          {pipelineStages.map((stage, idx) => (
            <button
              key={stage.stage}
              onClick={() => setActiveStageStep(idx)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer flex items-center gap-2 ${
                activeStageStep === idx
                  ? 'bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] shadow-sm'
                  : 'bg-white dark:bg-[#1E201E] border border-[#DFE4DC] dark:border-[#292A28] text-[#576157] dark:text-[#BFC9BE] hover:bg-[#F5F3F0]'
              }`}
            >
              <span>{stage.emoji}</span>
              <span>{stage.stage}</span>
            </button>
          ))}
        </div>

        {/* Active Stage Card Showcase */}
        {(() => {
          const s = pipelineStages[activeStageStep]
          return (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-lg grid grid-cols-1 lg:grid-cols-2 gap-8 items-center">
              <div className="space-y-4">
                <div className="flex items-center gap-3">
                  <span className="text-3xl">{s.emoji}</span>
                  <div>
                    <h4 className="font-serif font-bold text-2xl text-[#1B1C1A] dark:text-[#FAF9F6]">
                      Phase {activeStageStep + 1}: {s.stage}
                    </h4>
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#3B523F] dark:text-[#B3CDB5]">
                      {s.tagline}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
                  {s.desc}
                </p>
                <div className="space-y-2 pt-2">
                  {s.features.map((feat, i) => (
                    <div key={i} className="flex items-center gap-2.5 text-xs font-medium text-[#1B1C1A] dark:text-[#E3E2DF]">
                      <span className="text-emerald-600 dark:text-emerald-400 font-bold">✓</span>
                      <span>{feat}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-4 flex items-center gap-4 text-xs text-[#737972] dark:text-[#8D928B]">
                  <span>👈 Swipe left to Trash (14-day recovery)</span>
                  <span>👉 Swipe right to Pin / Prioritize</span>
                </div>
              </div>

              {/* Visual Card Preview */}
              <div className="p-6 rounded-xl bg-[#FAF9F6] dark:bg-[#121412] border border-[#EFEEEA] dark:border-[#292A28] space-y-4">
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold uppercase tracking-wider px-2.5 py-1 rounded-md border ${s.badgeColor}`}>
                    {s.previewBadge}
                  </span>
                  <span className="text-xs text-[#737972] dark:text-[#8D928B] font-mono">Stage 0{activeStageStep + 1}</span>
                </div>
                <h5 className="font-serif font-bold text-lg text-[#1B1C1A] dark:text-[#FAF9F6]">
                  {s.previewTitle}
                </h5>
                <p className="text-xs text-[#576157] dark:text-[#BFC9BE]">
                  {s.previewMeta}
                </p>
                <div className="pt-2 border-t border-[#EFEEEA] dark:border-[#292A28] flex items-center justify-between">
                  <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                    Interactive card in studio
                  </span>
                  <button
                    onClick={handleQuickLaunch}
                    className="text-xs font-semibold underline text-[#3B523F] dark:text-[#B3CDB5] cursor-pointer"
                  >
                    Open Studio →
                  </button>
                </div>
              </div>
            </div>
          )
        })()}
      </section>

      {/* Feature Deep Dive 3: Visual Urgency Calendar */}
      <section id="calendar" className="py-20 bg-[#F5F3F0] dark:bg-[#161816] border-y border-[#E3E2DF] dark:border-[#292A28]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            {/* Visual Media */}
            <div className="order-2 lg:order-1 relative rounded-2xl overflow-hidden shadow-xl border border-[#DFE4DC] dark:border-[#434842]">
              <img
                src="https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80"
                alt="Clean workspace with planner and calendar"
                className="w-full h-80 sm:h-96 object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-6 flex flex-col justify-end text-white">
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-xs uppercase tracking-wider font-bold text-amber-300">Schedule Ledger</span>
                </div>
                <h4 className="font-serif font-bold text-xl">
                  Color-Coded Deadlines at a Single Glance
                </h4>
                <div className="grid grid-cols-2 gap-2 mt-2 text-xs text-white/90">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                    <span>Orange = Due Today</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-yellow-400" />
                    <span>Yellow = Approaching (48h)</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                    <span>Red = Missed Overdue</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span>Green = Completed</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Copy Content */}
            <div className="order-1 lg:order-2 space-y-6">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 text-xs font-semibold">
                📅 Smart Urgency Scheduling
              </div>
              <h3 className="font-serif text-3xl sm:text-5xl font-bold text-[#1B1C1A] dark:text-[#FAF9F6] leading-tight">
                Never scramble on <br />
                posting day again.
              </h3>
              <p className="text-base text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
                Most calendar apps only tell you when a deadline has passed. SeedSpace’s Schedule Ledger proactively warns you 48 hours before with yellow alerts, gives you clear orange indicators when it's game day, and tracks completed work in green.
              </p>
              <ul className="space-y-3 text-sm text-[#1B1C1A] dark:text-[#E3E2DF]">
                <li className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-bold">✓</span>
                  <span><strong>Tap Any Date to Plan:</strong> Click any day to assign a seed or draft a scheduled post.</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-bold">✓</span>
                  <span><strong>Colored Ledger Edges:</strong> Instantly prioritize what needs to be recorded vs what is already in post-production.</span>
                </li>
                <li className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center text-xs font-bold">✓</span>
                  <span><strong>Streak Safeguard:</strong> Easily reschedule before deadlines pass to protect your hard-earned streak.</span>
                </li>
              </ul>
              <div className="pt-2">
                <button
                  onClick={handleQuickLaunch}
                  className="px-6 py-3 rounded-xl bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] font-semibold text-sm shadow-sm hover:bg-[#2d3f30] dark:hover:bg-[#9cb69e] cursor-pointer"
                >
                  View Urgency Calendar in Studio →
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Feature Deep Dive 4: Studio AI */}
      <section id="studio-ai" className="py-20 sm:py-28 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-800 dark:text-indigo-300 text-xs font-semibold">
              ✨ Creative Co-Pilot
            </div>
            <h3 className="font-serif text-3xl sm:text-5xl font-bold text-[#1B1C1A] dark:text-[#FAF9F6] leading-tight">
              Studio AI: Brainstorm hooks,<br />
              shot lists & script drafts.
            </h3>
            <p className="text-base text-[#576157] dark:text-[#BFC9BE] leading-relaxed">
              Don't stare at a blank cursor. Studio AI plugs directly into your idea cards. Select any Seed, Sprout, or Script to immediately prime the assistant with your notes, angles, and audience goals.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs">
                <h5 className="font-bold text-[#1B1C1A] dark:text-[#FAF9F6] mb-1">🎣 5 Hook Variations</h5>
                <p className="text-[#576157] dark:text-[#BFC9BE]">Generate contrarian, curious, and direct value hooks tailored to short-form and long-form.</p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs">
                <h5 className="font-bold text-[#1B1C1A] dark:text-[#FAF9F6] mb-1">🎬 Video Shot Lists</h5>
                <p className="text-[#576157] dark:text-[#BFC9BE]">Turn abstract ideas into timestamped B-roll, A-roll, and talking-head cues.</p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs">
                <h5 className="font-bold text-[#1B1C1A] dark:text-[#FAF9F6] mb-1">💬 Multi-Session History</h5>
                <p className="text-[#576157] dark:text-[#BFC9BE]">Revisit earlier brainstorms anytime. Every conversation is stored and organized by date.</p>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs">
                <h5 className="font-bold text-[#1B1C1A] dark:text-[#FAF9F6] mb-1">🎯 4-Category Idea Picker</h5>
                <p className="text-[#576157] dark:text-[#BFC9BE]">Click the pulsing '+' button to pick an existing idea card and work on it immediately.</p>
              </div>
            </div>
          </div>

          {/* Interactive Chat Session Preview */}
          <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-lg space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EFEEEA] dark:border-[#292A28]">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-sm">
                  ✨
                </div>
                <div>
                  <h4 className="font-serif font-bold text-sm text-[#1B1C1A] dark:text-[#FAF9F6]">
                    Studio AI Chat
                  </h4>
                  <span className="text-[11px] text-[#737972] dark:text-[#8D928B]">
                    Primed on: "How to Build a High-Trust Audience"
                  </span>
                </div>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300">
                Active
              </span>
            </div>

            {/* Chat Messages Mockup */}
            <div className="space-y-3 text-xs">
              <div className="bg-[#FAF9F6] dark:bg-[#121412] p-3 rounded-xl border border-[#EFEEEA] dark:border-[#292A28] max-w-[85%]">
                <p className="font-medium text-[#1B1C1A] dark:text-[#E3E2DF]">
                  "Give me 3 punchy opening lines for a 60-second video comparing solo creators to agency bloated teams."
                </p>
              </div>

              <div className="bg-indigo-50 dark:bg-indigo-950/40 p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 max-w-[90%] ml-auto space-y-2 text-[#1B1C1A] dark:text-[#E3E2DF]">
                <div className="font-bold text-indigo-800 dark:text-indigo-300 text-[11px]">
                  ✨ Studio AI
                </div>
                <p>Here are 3 tested hooks:</p>
                <div className="space-y-1.5 pl-2 border-l-2 border-indigo-400">
                  <p><strong>1. The Shock:</strong> "A 12-person agency just billed \$8,000 for something one creator made in 40 minutes on an iPhone."</p>
                  <p><strong>2. The Curiosity Gap:</strong> "The biggest media companies in the world are terrified of 20-year-olds with laptops. Here's why."</p>
                  <p><strong>3. The Contrarian:</strong> "Stop hiring marketing agencies. Hire one obsessed creator instead."</p>
                </div>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-[#EFEEEA] dark:border-[#292A28]">
              <span className="text-xs text-[#737972] dark:text-[#8D928B]">
                Start a live brainstorm in the studio.
              </span>
              <button
                onClick={handleQuickLaunch}
                className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] hover:bg-[#2d3f30] dark:hover:bg-[#9cb69e] cursor-pointer"
              >
                Launch Studio AI →
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Creator Testimonials */}
      <section className="py-20 bg-[#F5F3F0] dark:bg-[#161816] border-y border-[#E3E2DF] dark:border-[#292A28]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-16">
            <h2 className="text-xs font-bold uppercase tracking-widest text-[#3B523F] dark:text-[#B3CDB5] mb-3">
              Loved by Creators
            </h2>
            <h3 className="font-serif text-3xl sm:text-4xl font-bold text-[#1B1C1A] dark:text-[#FAF9F6]">
              Real creators. Real consistency.
            </h3>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs space-y-4">
              <p className="text-sm text-[#576157] dark:text-[#BFC9BE] italic leading-relaxed">
                "The voice memo feature changed my entire week. I record 3-minute rants while walking the dog, and when I sit down at my desk, the raw transcript is right there in my Seed bank."
              </p>
              <div className="flex items-center gap-3 pt-2">
                <img
                  src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=120&q=80"
                  alt="Creator Avatar"
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div>
                  <h5 className="font-semibold text-sm text-[#1B1C1A] dark:text-[#FAF9F6]">Amina M.</h5>
                  <span className="text-xs text-[#737972] dark:text-[#8D928B]">YouTube Video Essayist (45k subs)</span>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs space-y-4">
              <p className="text-sm text-[#576157] dark:text-[#BFC9BE] italic leading-relaxed">
                "Other apps reward you just for checking in. SeedSpace’s streak only ticks up when I actually fulfill a scheduled posting day. It finally broke my habit of perfectionist procrastination."
              </p>
              <div className="flex items-center gap-3 pt-2">
                <img
                  src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=120&q=80"
                  alt="Creator Avatar"
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div>
                  <h5 className="font-semibold text-sm text-[#1B1C1A] dark:text-[#FAF9F6]">David K.</h5>
                  <span className="text-xs text-[#737972] dark:text-[#8D928B]">Substack Tech Writer</span>
                </div>
              </div>
            </div>

            <div className="p-6 rounded-2xl bg-white dark:bg-[#1A1C1A] border border-[#DFE4DC] dark:border-[#292A28] shadow-xs space-y-4">
              <p className="text-sm text-[#576157] dark:text-[#BFC9BE] italic leading-relaxed">
                "The yellow 48-hour urgency dot saved my sanity. I used to scramble at 10 PM on posting days. Now I know on Tuesday what I need to shoot for Thursday. Clean and indispensable."
              </p>
              <div className="flex items-center gap-3 pt-2">
                <img
                  src="https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=120&q=80"
                  alt="Creator Avatar"
                  className="w-10 h-10 rounded-full object-cover"
                />
                <div>
                  <h5 className="font-semibold text-sm text-[#1B1C1A] dark:text-[#FAF9F6]">Sara L.</h5>
                  <span className="text-xs text-[#737972] dark:text-[#8D928B]">Short-form Tech Educator</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom CTA Banner */}
      <section className="py-20 sm:py-28 relative overflow-hidden text-center max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="p-8 sm:p-14 rounded-3xl bg-gradient-to-tr from-[#3B523F] via-[#526A56] to-[#8A6D3B] dark:from-[#1F201E] dark:via-[#292A28] dark:to-[#383A38] text-white shadow-2xl relative">
          <div className="max-w-2xl mx-auto space-y-6">
            <span className="inline-block px-3.5 py-1 rounded-full bg-white/15 backdrop-blur-xs text-xs font-semibold uppercase tracking-wider text-emerald-200">
              Start Free Today
            </span>
            <h3 className="font-serif text-3xl sm:text-5xl font-bold tracking-tight leading-tight">
              Turn your fleeting sparks into consistent published work.
            </h3>
            <p className="text-sm sm:text-base text-white/85 leading-relaxed">
              Launch the full Creator Studio in 1 click. Capture your first voice note, explore the urgency calendar, and test Studio AI with zero friction.
            </p>
            <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-4">
              <button
                onClick={handleQuickLaunch}
                className="w-full sm:w-auto px-8 py-4 rounded-xl bg-white text-[#121412] font-bold text-base shadow-lg hover:bg-emerald-50 transition-all transform hover:-translate-y-0.5 cursor-pointer"
              >
                Launch Creator Studio (Free Demo) →
              </button>
              <button
                onClick={() => setShowAuthModal(true)}
                className="w-full sm:w-auto px-6 py-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white font-semibold text-base transition-colors cursor-pointer"
              >
                Sign In with Account
              </button>
            </div>
            <div className="text-xs text-white/70 pt-2">
              Runs in browser · Offline PWA ready · No credit card needed
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-[#E3E2DF] dark:border-[#292A28] py-12 bg-white dark:bg-[#121412] text-xs text-[#737972] dark:text-[#8D928B]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] flex items-center justify-center font-bold font-serif text-base">
              🌱
            </div>
            <span className="font-serif font-bold text-base text-[#1B1C1A] dark:text-[#FAF9F6]">
              SeedSpace
            </span>
            <span className="text-[11px]">© 2026 SeedSpace Studio. All rights reserved.</span>
          </div>

          <div className="flex items-center gap-6">
            <a href="#pipeline" className="hover:underline">The 4 Stages</a>
            <a href="#voice" className="hover:underline">Voice Memo Capture</a>
            <a href="#calendar" className="hover:underline">Urgency Ledger</a>
            <a href="#studio-ai" className="hover:underline">Studio AI</a>
            <button onClick={handleQuickLaunch} className="font-semibold text-[#3B523F] dark:text-[#B3CDB5] hover:underline cursor-pointer">
              Launch Studio →
            </button>
          </div>
        </div>
      </footer>

      {/* Sign In / Auth Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-fade-in">
          <div className="bg-white dark:bg-[#1E201E] w-full max-w-md rounded-2xl p-6 sm:p-8 border border-[#DFE4DC] dark:border-[#434842] shadow-2xl relative space-y-6">
            <button
              onClick={() => setShowAuthModal(false)}
              className="absolute top-4 right-4 p-2 text-[#737972] hover:text-[#1B1C1A] dark:hover:text-white rounded-lg transition-colors"
            >
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>

            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-[#3B523F] to-[#526A56] dark:from-[#B3CDB5] dark:to-[#8C5446] text-white dark:text-[#121412] mx-auto flex items-center justify-center font-bold text-2xl font-serif">
                🌱
              </div>
              <h3 className="font-serif font-bold text-2xl text-[#1B1C1A] dark:text-[#FAF9F6]">
                Welcome to SeedSpace
              </h3>
              <p className="text-xs text-[#576157] dark:text-[#BFC9BE]">
                Sign in to sync your creator bank or explore immediately as a guest.
              </p>
            </div>

            {/* Quick Guest Access Button */}
            <button
              onClick={() => {
                setShowAuthModal(false)
                handleQuickLaunch()
              }}
              className="w-full py-3.5 px-4 rounded-xl bg-[#3B523F] dark:bg-[#B3CDB5] text-white dark:text-[#121412] font-semibold text-sm shadow-sm hover:bg-[#2d3f30] dark:hover:bg-[#9cb69e] flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Instant Guest Access (Launch Demo)</span>
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </button>

            <div className="relative flex items-center justify-center">
              <div className="border-t border-[#DFE4DC] dark:border-[#292A28] w-full" />
              <span className="bg-white dark:bg-[#1E201E] px-3 text-[11px] font-semibold text-[#737972] uppercase tracking-wider">
                Or Sign In With Email
              </span>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#576157] dark:text-[#BFC9BE] mb-1">
                  Your Name / Handle
                </label>
                <input
                  type="text"
                  placeholder="e.g. Alex Rivera"
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFE4DC] dark:border-[#434842] bg-[#FAF9F6] dark:bg-[#121412] text-sm text-[#1B1C1A] dark:text-[#FAF9F6] focus:outline-hidden focus:ring-2 focus:ring-[#3B523F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#576157] dark:text-[#BFC9BE] mb-1">
                  Email Address
                </label>
                <input
                  type="email"
                  placeholder="creator@seedspace.app"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DFE4DC] dark:border-[#434842] bg-[#FAF9F6] dark:bg-[#121412] text-sm text-[#1B1C1A] dark:text-[#FAF9F6] focus:outline-hidden focus:ring-2 focus:ring-[#3B523F]"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 px-4 rounded-xl bg-white dark:bg-[#292A28] border border-[#DFE4DC] dark:border-[#434842] text-[#1B1C1A] dark:text-[#FAF9F6] font-semibold text-sm hover:bg-[#F5F3F0] dark:hover:bg-[#343533] transition-colors cursor-pointer"
              >
                Continue with Account →
              </button>
            </form>

            <p className="text-[11px] text-center text-[#737972] dark:text-[#8D928B]">
              By continuing you agree to SeedSpace's Creator Terms & Privacy.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
