export function titleFromNotes(value: string) {
  const text = value.trim().replace(/\s+/g, ' ')
  const sentence = text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text
  return sentence.length > 200 ? shortenTitle(sentence, 200) : sentence
}

export function shortenTitle(title: string, max: number) {
  if (title.length <= max) return title
  const slice = title.slice(0, max - 1)
  const space = slice.lastIndexOf(' ')
  return (space >= max / 2 ? slice.slice(0, space) : slice).trimEnd() + '…'
}

export function ideaPickerLabels(titles: string[]) {
  const labels = titles.map(title => shortenTitle(title.trim().replace(/\s+/g, ' ') || 'Untitled idea', 28))
  const counts = new Map<string, number>()
  labels.forEach(label => counts.set(label, (counts.get(label) ?? 0) + 1))
  return labels.map((label, index) => (counts.get(label) ?? 0) > 1 ? `${label} · ${index + 1}` : label)
}
