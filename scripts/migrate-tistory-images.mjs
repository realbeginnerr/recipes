// Moves Tistory/Kakao CDN images (whose signed addresses expire every month) into the site's own files.
//   node scripts/migrate-tistory-images.mjs          read only: where they are used and which can still be downloaded
//   ... --save    downloads, compresses to WebP into public/images/recipes/tistory/, writes the address map
//   ... --apply   after the files are deployed: checks each live address, then rewrites Firestore (with backup)
import { backupFile } from './work-paths.mjs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const project = 'recipes-5a663'
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`
const folder = new URL('../public/images/recipes/tistory/', import.meta.url)
const mapFile = new URL('./tistory-image-map.json', import.meta.url)
const sitePath = '/recipes/images/recipes/tistory/'
const liveOrigin = 'https://realbeginnerr.github.io'
const mode = process.argv.includes('--apply') ? 'apply' : process.argv.includes('--save') ? 'save' : 'report'
const token = execFileSync('gcloud.cmd', ['auth', 'print-access-token'], { encoding: 'utf8', shell: true }).trim()
const isTistory = value => /^https?:\/\/[^/]*(daumcdn\.net|kakaocdn\.net|tistory\.com)\//i.test(value)

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw new Error(`${response.status}: ${(await response.text()).slice(0, 300)}`)
  return response.json()
}

async function listAll(collection) {
  const documents = []
  let pageToken = ''
  do {
    const page = await request(`${base}/${collection}?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`)
    documents.push(...(page.documents ?? []))
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return documents
}

function collectStrings(value, found) {
  if (!value || typeof value !== 'object') return
  if (typeof value.stringValue === 'string' && isTistory(value.stringValue)) found.add(value.stringValue)
  for (const child of Object.values(value)) collectStrings(child, found)
}

function replaceStrings(value, map) {
  if (Array.isArray(value)) return value.map(child => replaceStrings(child, map))
  if (!value || typeof value !== 'object') return value
  if (typeof value.stringValue === 'string' && map[value.stringValue]) return { ...value, stringValue: map[value.stringValue] }
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, replaceStrings(child, map)]))
}

// A raw kakaocdn address dies at its expiry; the daumcdn thumbnail proxy may still hold a cached copy.
async function download(url) {
  const list = [url]
  if (/blog\.kakaocdn\.net/.test(url)) list.push(`https://img1.daumcdn.net/thumb/R1280x0/?scode=mtistory2&fname=${encodeURIComponent(url)}`)
  for (const candidate of list) {
    try {
      const response = await fetch(candidate, { signal: AbortSignal.timeout(30000) })
      if (response.ok && response.headers.get('content-type')?.startsWith('image/')) return Buffer.from(await response.arrayBuffer())
    } catch { /* try the next address */ }
  }
  return null
}

const collections = (await request(`${base}:listCollectionIds`, { method: 'POST', body: '{}' })).collectionIds
const usage = []
for (const collection of collections) {
  for (const document of await listAll(collection)) {
    const found = new Set()
    collectStrings(document.fields, found)
    if (found.size) usage.push({ collection, document, urls: [...found] })
  }
}
const unique = [...new Set(usage.flatMap(entry => entry.urls))]
const name = entry => entry.document.fields.nameKo?.stringValue || entry.document.fields.name?.stringValue || entry.document.name.split('/').pop()

if (mode === 'save') {
  const { default: sharp } = await import('sharp')
  mkdirSync(folder, { recursive: true })
  const map = existsSync(mapFile) ? JSON.parse(readFileSync(mapFile, 'utf8')) : {}
  const missing = []
  let bytes = 0
  for (const url of unique) {
    if (map[url]) continue
    const original = await download(url)
    if (!original) { missing.push(url); continue }
    const file = `${createHash('sha1').update(url).digest('hex').slice(0, 16)}.webp`
    const webp = await sharp(original).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    writeFileSync(new URL(file, folder), webp)
    bytes += webp.length
    map[url] = sitePath + file
  }
  writeFileSync(mapFile, JSON.stringify(map, null, 2))
  console.log(JSON.stringify({ saved: Object.keys(map).length, newKB: Math.round(bytes / 1024), missing: missing.length,
    missingIn: usage.filter(e => e.urls.some(url => missing.includes(url))).map(e => `${e.collection}:${name(e)}`) }, null, 2))
} else if (mode === 'apply') {
  const map = JSON.parse(readFileSync(mapFile, 'utf8'))
  for (const path of new Set(Object.values(map))) {
    const response = await fetch(liveOrigin + path)
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error(`Not deployed yet: ${path}`)
  }
  const backup = backupFile('tistory-images')
  writeFileSync(backup, JSON.stringify(usage.map(entry => entry.document), null, 2))
  console.log(`Backup: ${backup.pathname}`)
  let updated = 0
  for (const entry of usage) {
    if (!entry.urls.some(url => map[url])) continue
    const fields = Object.fromEntries(Object.entries(entry.document.fields).filter(([, value]) => { const found = new Set(); collectStrings(value, found); return [...found].some(url => map[url]) }))
    const changed = replaceStrings(fields, map)
    const mask = Object.keys(changed).map(key => `updateMask.fieldPaths=${encodeURIComponent(/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : `\`${key}\``)}`).join('&')
    const id = entry.document.name.split('/').pop()
    await request(`${base}/${entry.collection}/${id}?${mask}&currentDocument.updateTime=${encodeURIComponent(entry.document.updateTime)}`, { method: 'PATCH', body: JSON.stringify({ fields: changed }) })
    updated += 1
  }
  console.log(`Updated documents: ${updated}`)
} else {
  const missing = []
  for (const url of unique) if (!await download(url)) missing.push(url)
  console.log(JSON.stringify({ documents: usage.length, images: unique.length, downloadable: unique.length - missing.length,
    missingIn: usage.filter(e => e.urls.some(url => missing.includes(url))).map(e => `${e.collection}:${name(e)}`) }, null, 2))
}
