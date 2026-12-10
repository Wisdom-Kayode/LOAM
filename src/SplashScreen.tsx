import { LoamLogo } from './components/LoamLogo'
export function SplashScreen({ dark }: { dark: boolean }) {
  return <main className="loam-launch" role="status" aria-label="Opening Loam">
    <div className="loam-launch-mark"><LoamLogo dark={dark} mark className="loam-launch-symbol" /></div>
    <LoamLogo dark={dark} className="loam-launch-wordmark" />
    <p className="loam-muted">Opening your studio...</p>
  </main>
}
