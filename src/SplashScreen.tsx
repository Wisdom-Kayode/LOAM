import React, { useEffect, useState } from 'react'

interface SplashScreenProps {
  onComplete: () => void
  durationMs?: number
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  onComplete,
  durationMs = 2200,
}) => {
  const [phase, setPhase] = useState<'enter' | 'reveal' | 'exit'>('enter')

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('reveal'), 420)
    const t2 = setTimeout(() => setPhase('exit'), durationMs - 380)
    const t3 = setTimeout(() => onComplete(), durationMs)

    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
    }
  }, [durationMs, onComplete])

  return (
    <div
      onClick={onComplete}
      role="status"
      aria-label="Loading LOAM Studio"
      className={`fixed inset-0 z-50 flex flex-col items-center justify-between px-6 py-12 cursor-pointer select-none transition-all duration-500 ${phase === 'exit' ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
        }`}
      style={{
        background: 'radial-gradient(circle at 50% 42%, #FFFDF7 0%, #FDF9EC 58%, #F4E9D7 100%)',
      }}
    >
      <div className="pt-2 flex items-center gap-2">
        <span className="w-2 h-2 rounded-full bg-[#5C2E0E] animate-pulse" />
        <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#753D15]/80">
          Creator Workspace
        </span>
      </div>

      <div className="flex flex-col items-center justify-center gap-6 max-w-xs w-full">
        <div className="relative flex items-center justify-center">
          <div
            className={`absolute w-32 h-32 rounded-full bg-[#5C2E0E]/10 transition-all duration-700 ${phase === 'enter' ? 'scale-75 opacity-0' : 'scale-110 opacity-100 animate-ping'
              }`}
            style={{ animationDuration: '2.4s' }}
          />
          <div
            className={`absolute w-28 h-28 rounded-full bg-[#B57445]/15 blur-xl transition-all duration-700 ${phase === 'enter' ? 'scale-50 opacity-0' : 'scale-125 opacity-100'
              }`}
          />
          <div
            className={`relative w-24 h-24 rounded-full overflow-hidden shadow-2xl ring-4 ring-[#5C2E0E]/15 transition-all duration-700 ease-out ${phase === 'enter' ? 'translate-y-6 scale-75 opacity-0' : 'translate-y-0 scale-100 opacity-100'
              }`}
          >
            <img
              src="/logos/loam-icon.jpg"
              alt="LOAM bulb emblem"
              className="w-full h-full object-cover scale-[1.12]"
            />
          </div>
        </div>

        <div
          className={`flex flex-col items-center gap-3 transition-all duration-700 delay-150 ${phase === 'enter' ? 'translate-y-4 opacity-0' : 'translate-y-0 opacity-100'
            }`}
        >
          <div className="w-52 sm:w-60 overflow-hidden flex items-center justify-center">
            <img
              src="/logos/loam-full.jpg"
              alt="LOAM"
              className="w-full h-auto object-contain mix-blend-multiply"
            />
          </div>
          <p className="text-center text-xs sm:text-sm font-medium text-[#6B4E3B] tracking-wide">
            Fertile ground for every creative spark.
          </p>
        </div>
      </div>

      <div className="w-full max-w-[220px] flex flex-col items-center gap-3">
        <div className="w-full h-1.5 rounded-full bg-[#5C2E0E]/12 overflow-hidden">
          <div className="h-full rounded-full bg-gradient-to-r from-[#4B240A] via-[#753D15] to-[#B57445] loam-splash-bar" />
        </div>
        <span className="text-[11px] font-medium text-[#753D15]/70">
          Tap anywhere to continue
        </span>
      </div>
    </div>
  )
}

