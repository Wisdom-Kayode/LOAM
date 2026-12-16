export function LoamLogo({ dark, mark = false, className }: { dark: boolean; mark?: boolean; className?: string }) {
  const asset = mark ? 'icon' : 'wordmark'
  const theme = dark ? 'dark' : 'light'
  return <img src={import.meta.env.BASE_URL + 'logos/loam-' + asset + '-' + theme + '.svg'} alt="Loam" className={className} />
}
