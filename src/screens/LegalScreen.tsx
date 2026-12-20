import { LoamLogo } from '../components/LoamLogo'

export function LegalScreen({ dark, page, contact }: {
  dark: boolean
  page: 'privacy' | 'terms'
  contact: string
}) {
  const privacy = page === 'privacy'
  return (
    <main className="loam-overview loam-legal">
      <header className="loam-screen-header">
        <LoamLogo dark={dark} className="h-9 w-auto" />
        <a href={import.meta.env.BASE_URL}>Back to Loam</a>
      </header>
      <article className="loam-tile">
        <h1>{privacy ? 'Privacy Policy' : 'Terms of Use'}</h1>
        {privacy ? <>
          <h2>What Loam stores</h2>
          <p>LOAM uses browser storage on this device for ideas, notes, recordings, preferences, schedules and AI conversations. Signed-in workspaces also store this data, drafts and tour progress in your Supabase account for cross-device sync. A local studio stays separate until you choose to copy its work. Loam records account identifiers and AI request metadata to enforce usage limits.</p>
          <h2>AI and voice features</h2>
          <p>When you ask the AI helper for a response, Loam sends the text you submit and any attached idea title to Anthropic. Drafting a script sends its title, notes, and hook. Browser dictation may use your device provider’s speech service. On-device English dictation downloads a speech model and processes audio locally. Dictated text becomes part of your notes.</p>
          <h2>Usage and performance analytics</h2>
          <p>On the deployed site, Loam uses Vercel Web Analytics and Speed Insights to measure visits and page performance. Loam removes query strings and fragments from reported URLs and does not attach your display name, email, ideas, recordings, or AI conversations to analytics events.</p>
          <h2>Removing your data</h2>
          <p>Delete individual ideas in the studio or use browser settings to clear local data. Clearing browser storage does not delete a synced account copy. Account deletion removes the associated cloud workspace when successful. Clear Loam’s site data on any other device where you used it.</p>
        </> : <>
          <h2>Your workspace</h2>
          <p>Use Loam to capture, draft, and plan your own creative work. You’re responsible for the content you enter and should use material you have permission to use.</p>
          <h2>AI and availability</h2>
          <p>Review AI-generated drafts before publishing. AI requests are subject to usage limits and may be temporarily unavailable. Keep a separate copy of important work. Browser storage can be cleared or become unavailable.</p>
          <h2>Account use</h2>
          <p>Keep your sign-in details private. Do not use Loam to harm others, access another person’s account, or interfere with the service.</p>
        </>}
        <h2>Contact</h2>
        <p>{contact}</p>
      </article>
    </main>
  )
}
