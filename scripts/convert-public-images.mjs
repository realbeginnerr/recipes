// Converts PNG/JPEG files in public/images to WebP and moves every reference (source code and Firestore) to the new file.
//   (no flag)   read only: files, sizes and where each one is referenced
//   --convert   write .webp next to each original and rewrite source references (originals stay for now)
//   --apply     after deploy: rewrite Firestore strings (with backup)
//   --cleanup   delete originals that nothing references any more
// The folder 임시보관중(삭제하지마) is left untouched on purpose.
import { backupFile } from './work-paths.mjs'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const imageRoot = path.join(root, 'public/images')
const skipFolder = '임시보관중(삭제하지마)'
const mode = ['--convert', '--apply', '--cleanup'].find(flag => process.argv.includes(flag)) ?? 'report'
const project = 'recipes-5a663'
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`
const token = execFileSync('gcloud.cmd', ['auth', 'print-access-token'], { encoding: 'utf8', shell: true }).trim()

function walk(directory, out = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) { if (entry.name !== skipFolder) walk(file, out) } else out.push(file)
  }
  return out
}
const relative = file => path.relative(imageRoot, file).split(path.sep).join('/')
const targets = walk(imageRoot).filter(file => /\.(png|jpe?g)$/i.test(file)).map(file => {
  const rel = relative(file)
  const webp = rel.replace(/\.(png|jpe?g)$/i, '.webp')
  return { file, rel, webp, size: statSync(file).size }
})
// The forms an address can take: raw, encodeURI and each segment encoded.
const forms = rel => [...new Set([rel, encodeURI(rel), rel.split('/').map(encodeURIComponent).join('/')])]
const swapText = (text, target) => {
  let out = text
  const webpForms = forms(target.webp)
  forms(target.rel).forEach((form, index) => { out = out.split(`images/${form}`).join(`images/${webpForms[index] ?? webpForms[0]}`) })
  return out
}
const usesText = (text, target) => forms(target.rel).some(form => text.includes(`images/${form}`))

function sourceFiles(directory, out = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name)
    if (entry.isDirectory()) sourceFiles(file, out)
    else if (/\.(tsx?|css|scss|html|json|mjs)$/.test(entry.name)) out.push(file)
  }
  return out
}
const sources = [...sourceFiles(path.join(root, 'src')), path.join(root, 'index.html'), path.join(root, 'public/404.html')]

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw new Error(`${response.status}: ${(await response.text()).slice(0, 300)}`)
  return response.json()
}
async function allDocuments() {
  const collections = (await request(`${base}:listCollectionIds`, { method: 'POST', body: '{}' })).collectionIds
  const documents = []
  for (const collection of collections) {
    let pageToken = ''
    do {
      const page = await request(`${base}/${collection}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`)
      documents.push(...(page.documents ?? []).map(document => ({ collection, document })))
      pageToken = page.nextPageToken ?? ''
    } while (pageToken)
  }
  return documents
}
function strings(value, out = []) {
  if (!value || typeof value !== 'object') return out
  if (typeof value.stringValue === 'string') out.push(value.stringValue)
  for (const child of Object.values(value)) strings(child, out)
  return out
}
function replaceIn(value, swap) {
  if (Array.isArray(value)) return value.map(child => replaceIn(child, swap))
  if (!value || typeof value !== 'object') return value
  if (typeof value.stringValue === 'string') return { ...value, stringValue: swap(value.stringValue) }
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, replaceIn(child, swap)]))
}

const documents = await allDocuments()
const dataStrings = documents.flatMap(({ document }) => strings(document.fields))
const usage = target => ({
  source: sources.filter(file => usesText(readFileSync(file, 'utf8'), target)).length,
  data: dataStrings.filter(text => usesText(text, target)).length,
})

if (mode === 'report') {
  const rows = targets.map(target => ({ ...target, ...usage(target) }))
  const mb = bytes => (bytes / 1048576).toFixed(1)
  console.log(JSON.stringify({
    files: rows.length, totalMB: mb(rows.reduce((sum, row) => sum + row.size, 0)),
    usedInSource: rows.filter(row => row.source).length, usedInData: rows.filter(row => row.data).length,
    unused: rows.filter(row => !row.source && !row.data).length,
  }, null, 2))
} else if (mode === '--convert') {
  const { default: sharp } = await import('sharp')
  let before = 0, after = 0
  for (const target of targets) {
    // Full-width backgrounds keep more pixels than card photos.
    const width = /^(service\/|bg )/.test(target.rel) ? 2400 : 1600
    const webp = await sharp(readFileSync(target.file)).rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    writeFileSync(path.join(imageRoot, target.webp), webp)
    before += target.size; after += webp.length
  }
  let changedSources = 0
  for (const file of sources) {
    const text = readFileSync(file, 'utf8')
    const next = targets.reduce(swapText, text)
    if (next !== text) { writeFileSync(file, next); changedSources += 1 }
  }
  console.log(`Converted ${targets.length} files: ${(before / 1048576).toFixed(1)}MB -> ${(after / 1048576).toFixed(1)}MB; source files changed: ${changedSources}`)
} else if (mode === '--apply') {
  const used = targets.filter(target => dataStrings.some(text => usesText(text, target)))
  for (const target of used) {
    const response = await fetch(`https://realbeginnerr.github.io/recipes/images/${encodeURI(target.webp)}`)
    if (!response.ok) throw new Error(`Not deployed yet: ${target.webp}`)
  }
  const affected = documents.filter(({ document }) => strings(document.fields).some(text => used.some(target => usesText(text, target))))
  const backup = backupFile('webp-addresses')
  writeFileSync(backup, JSON.stringify(affected.map(entry => entry.document), null, 2))
  console.log(`Backup: ${backup.pathname}`)
  const swap = text => used.reduce(swapText, text)
  for (const { collection, document } of affected) {
    const changed = Object.fromEntries(Object.entries(document.fields).filter(([, value]) => JSON.stringify(replaceIn(value, swap)) !== JSON.stringify(value)).map(([key, value]) => [key, replaceIn(value, swap)]))
    const mask = Object.keys(changed).map(key => `updateMask.fieldPaths=${encodeURIComponent(/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : `\`${key}\``)}`).join('&')
    await request(`${base}/${collection}/${document.name.split('/').pop()}?${mask}&currentDocument.updateTime=${encodeURIComponent(document.updateTime)}`, { method: 'PATCH', body: JSON.stringify({ fields: changed }) })
  }
  console.log(`Updated documents: ${affected.length} (${used.length} images)`)
} else {
  const stillUsed = targets.filter(target => { const u = usage(target); return u.source || u.data })
  if (stillUsed.length) throw new Error(`Still referenced, nothing deleted: ${stillUsed.map(target => target.rel).join(', ')}`)
  for (const target of targets) unlinkSync(target.file)
  console.log(`Deleted ${targets.length} originals`)
}
