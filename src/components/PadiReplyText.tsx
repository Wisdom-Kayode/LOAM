import { Fragment, type ReactNode } from 'react'

const knownLabel = /^(concept|idea|opening hook|hook|opening line|shot list|shots|script|next step|call to action|cta)(?:\s+(\([^)]*\)))?(?::\s*(.*))?$/i
const listItem = /^(?:(\d+)[.)]|[-+*])\s+(.+)$/

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_)/g).map((part, index) => {
    if (index % 2 === 0) return part
    if (part.startsWith('**') && part.endsWith('**') || part.startsWith('__') && part.endsWith('__')) {
      return <strong key={index}>{part.slice(2, -2)}</strong>
    }
    return <em key={index}>{part.slice(1, -1)}</em>
  })
}

function replySections(text: string) {
  const sections: { title: string; hook: boolean; lines: string[] }[] = [{ title: '', hook: false, lines: [] }]
  for (const source of text.split(/\r?\n/)) {
    const line = source.trim()
    const heading = line.match(/^#{1,6}\s+(.+)$/)?.[1]
    const label = (heading ?? line).replace(/^(?:\*\*|__)(.*?)(?:\*\*|__)(?=\s|:|$)/, '$1')
    const match = label.match(knownLabel)
    if (match) {
      const [, name, detail, body] = match
      const hook = /hook|opening line/i.test(name)
      const title = (hook ? 'Opening hook' : name[0].toUpperCase() + name.slice(1).toLowerCase()) + (detail ? ' ' + detail : '')
      sections.push({ title, hook, lines: body ? [body] : [] })
    } else if (heading) {
      sections.push({ title: label, hook: false, lines: [] })
    } else {
      sections[sections.length - 1].lines.push(line)
    }
  }
  return sections
}

function replyBlocks(lines: string[]) {
  const blocks: ReactNode[] = []
  for (let index = 0; index < lines.length;) {
    if (!lines[index]) { index++; continue }
    const first = lines[index].match(listItem)
    const start = index
    if (first) {
      const items = []
      const ordered = Boolean(first[1])
      let current: RegExpMatchArray | null = first
      while (current && Boolean(current[1]) === ordered) {
        items.push(<li key={index}>{inline(current[2])}</li>)
        current = lines[++index]?.match(listItem) ?? null
      }
      blocks.push(ordered ? <ol key={start} start={Number(first[1])}>{items}</ol> : <ul key={start}>{items}</ul>)
    } else {
      while (lines[index] && !listItem.test(lines[index])) index++
      blocks.push(<p key={start}>{inline(lines.slice(start, index).join('\n'))}</p>)
    }
  }
  return blocks
}

export function PadiReplyText({ text }: { text: string }) {
  return <div className="loam-reply-text">{replySections(text).map(({ title, hook, lines }, index) => {
    const content = replyBlocks(lines)
    return title ? <section key={index} className={hook ? 'loam-reply-hook' : undefined}>
      <h3>{inline(title)}</h3>{content}
    </section> : <Fragment key={index}>{content}</Fragment>
  })}</div>
}
