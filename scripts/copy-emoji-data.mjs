// Copies the emoji list into public/ so the emoji picker loads it from our own site
// (instead of a third-party CDN, which a work network might block).
import { cpSync, mkdirSync } from 'node:fs'

mkdirSync('public/emojibase/en', { recursive: true })
for (const f of ['data.json', 'messages.json']) {
  cpSync(`node_modules/emojibase-data/en/${f}`, `public/emojibase/en/${f}`)
}
