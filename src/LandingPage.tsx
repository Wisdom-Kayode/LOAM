import { Icon } from './components/Icon'
import { LoamLogo } from './components/LoamLogo'

const steps = [
  { icon: 'lightbulb', title: 'Capture', detail: 'Save a thought, a hook, or a voice note in your idea bank.' },
  { icon: 'edit_note', title: 'Develop', detail: 'Turn your notes into a script and keep the draft with the idea.' },
  { icon: 'calendar_month', title: 'Plan', detail: 'Schedule your posts and track your publishing rhythm.' },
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
        <p>Loam is a creator studio for the work between a first thought and a published post.</p>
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
