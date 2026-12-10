import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const forbidden = /2023-06-01|\b(?:temperature|top_p|top_k)\b/g
let failed = false

for (const directory of ['supabase/functions', 'src']) {
  const path = join(root, directory)
  const entries = await readdir(path, { recursive: true, withFileTypes: true })
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const file = join(entry.parentPath, entry.name)
    const content = await readFile(file, 'utf8')
    for (const match of content.matchAll(forbidden)) {
      const line = content.slice(0, match.index).split('\n').length
      console.error(`FAIL ${relative(root, file)}:${line} contains ${match[0]}`)
      failed = true
    }
  }
}

if (failed) process.exitCode = 1
else console.log('PASS Anthropic API version and sampling parameter check')
