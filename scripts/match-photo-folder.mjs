// Read only: matches photos in 레시피사진/ to recipes by name (date prefixes, "(n)" and spaces ignored).
import { execFileSync } from 'node:child_process'
import { readdirSync } from 'node:fs'

const base = 'https://firestore.googleapis.com/v1/projects/recipes-5a663/databases/(default)/documents'
const token = execFileSync('gcloud.cmd', ['auth', 'print-access-token'], { encoding: 'utf8', shell: true }).trim()
const normalize = value => value.toLowerCase().replace(/[\s_\-+.,()]/g, '')
export const photoKey = file => normalize(file.replace(/\.[^.]+$/, '').replace(/^\d{6,7}[\s_]*/, '').replace(/\(\d+\)/g, ''))

export async function loadRecipes() {
  const documents = []
  let pageToken = ''
  do {
    const response = await fetch(`${base}/recipes?pageSize=300${pageToken ? `&pageToken=${pageToken}` : ''}`, { headers: { Authorization: `Bearer ${token}` } })
    const page = await response.json()
    documents.push(...(page.documents ?? []))
    pageToken = page.nextPageToken ?? ''
  } while (pageToken)
  return documents.filter(document => !document.fields.deleted?.booleanValue).map(document => ({
    id: document.name.split('/').pop(), document,
    nameKo: document.fields.nameKo?.stringValue ?? '', name: document.fields.name?.stringValue ?? '',
    images: [document.fields.imageUrl?.stringValue, ...(document.fields.imageUrls?.arrayValue?.values ?? []).map(value => value.stringValue)].filter(Boolean),
  }))
}

export function match(file, recipes) {
  const key = photoKey(file)
  const words = file.replace(/\.[^.]+$/, '').replace(/^\d{6,7}[\s_]*/, '').replace(/\(\d+\)/g, '').trim().split(/\s+/).map(normalize).filter(Boolean)
  const exact = recipes.filter(recipe => [recipe.nameKo, recipe.name].some(name => name && normalize(name) === key))
  if (exact.length) return exact
  // "샐러드 salad" or "soybeansoup": any single word equal to a Korean or English name.
  return recipes.filter(recipe => [recipe.nameKo, recipe.name].some(name => name && words.includes(normalize(name))))
}

if (process.argv[1]?.endsWith('match-photo-folder.mjs')) {
  const recipes = await loadRecipes()
  const files = readdirSync(new URL('../레시피사진/', import.meta.url))
  for (const file of files) {
    const found = match(file, recipes)
    console.log(`${file}\t=> ${found.map(recipe => `${recipe.nameKo} [${recipe.images.length ? (recipe.images.some(url => /daumcdn|kakaocdn/.test(url)) ? 'dead' : 'has') : 'none'}]`).join(' | ') || 'NO MATCH'}`)
  }
}
