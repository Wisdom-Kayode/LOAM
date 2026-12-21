import { Icon } from './components/Icon'
import { LoamLogo } from './components/LoamLogo'

const steps = [
  { icon: 'lightbulb', title: 'Capture', detail: 'Save a line, a project idea, or a voice note in your Idea Bank.' },
  { icon: 'edit_note', title: 'Develop', detail: 'Add notes, attach files, and keep your drafts with the original idea.' },
  { icon: 'calendar_month', title: 'Plan', detail: 'Plan when to share your work and track your publishing rhythm.' },
] as const

export function LandingPage({ dark, onToggleTheme, onOpenStudio }: {
  dark: boolean
  onToggleTheme: () => void
  onOpenStudio: () => void
}) {
  return (
    <main className="loam-overview">
      <header className="loam-screen-header">
        <LoamLogo dark={dark} className="h-9 w-auto" />
        <button type="button" className="loam-icon-button" aria-label={dark ? 'Use light theme' : 'Use dark theme'} onClick={onToggleTheme}>
          <Icon name={dark ? 'light_mode' : 'dark_mode'} />
        </button>
      </header>
      <section className="loam-overview-hero loam-feature">
        <h1>Make room for your next idea.</h1>
        <p>LOAM is a workspace for creative ideas, from the first thought to whatever you make next.</p>
        <button type="button" className="loam-inverse-button" onClick={onOpenStudio}>Open studio</button>
      </section>
      <section aria-label="How Loam works" className="loam-overview-steps">
        {steps.map(({ icon, title, detail }) => (
          <article className="loam-tile" key={title}>
            <Icon name={icon} />
            <h2>{title}</h2>
            <p className="loam-muted">{detail}</p>
          </article>
        ))}
      </section>
    </main>
  )
}
