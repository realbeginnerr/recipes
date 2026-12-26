// Puts photos from 레시피사진/ onto recipes whose photo is missing or a dead Tistory address.
//   --save   compress listed files to WebP under public/images/recipes/photos/ and write the plan
//   --apply  after deploy: check each live file, back up, then replace the dead address or set imageUrl
import { backupFile } from './work-paths.mjs'
import { loadRecipes } from './match-photo-folder.mjs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const base = 'https://firestore.googleapis.com/v1/projects/recipes-5a663/databases/(default)/documents'
const token = execFileSync('gcloud.cmd', ['auth', 'print-access-token'], { encoding: 'utf8', shell: true }).trim()
const source = new URL('../레시피사진/', import.meta.url)
const folder = new URL('../public/images/recipes/photos/', import.meta.url)
const planFile = new URL('./photo-folder-plan.json', import.meta.url)
const isDead = url => /daumcdn\.net|kakaocdn\.net/.test(url)
// File in 레시피사진 → recipe nameKo, confirmed by hand. Run 1 (12-06): missing or dead photos.
const fillPairs = {
  '261025_쭈꾸미볶음 (5).png': '쭈꾸미 볶음',
  '261026_고추장오이무침.png': '고추장 오이 무침',
  '261108 배추김치.png': '배추 김치',
  '261109 닭갈비.png': '닭갈비',
  '2611219 떡갈비.png': '떡갈비',
  '261124 고추 바사삭 치킨.png': '고추 바사삭 치킨',
  '261009 soybeansoup (2).png': '된장찌개',
  '261121 단팥앙금 밤.png': '팥앙금 + 밤',
  '261013_무전.jpg': '무전',
  '261029_푸팟퐁커리 (1).png': '푸팟퐁 카레',
}
// Run 2 (12-06, 대표님 지시): replace the working main photo with the folder photo.
const replacePairs = {
  '251208 김치 만두 (1).png': '김치만두',
  '260615_피자 (3).png': '피자',
  '260710_단팥빵.jpg': '단팥빵',
  '261009 jjajang (8).png': '짜장밥',
  '261009 샐러드 salad (1).png': '샐러드',
  '261025_식빵 (5).png': '식빵',
  '261025_프렌치토스트.png': '프렌치 토스트',
  '261026 어묵 꼬마김밥.png': '어묵 꼬마김밥',
  '261027_얼그레이 스콘 (1).png': '얼그레이 스콘',
  '261031 게살고로케 (1).png': '저지방 떠먹는 게살 고로케',
  '261031 소불고기 (3).png': '소불고기',
  '261101 감자탕.png': '순살 감자탕',
  '261101 양배추 라페 샐러드.png': '양배추 라페',
  '261102 겉절이 얼갈이.png': '겉절이',
  '261108 무생채.png': '무생채',
  '261109 밤식빵.png': '밤식빵',
  '261116 두부 드레싱 소스.png': '두부 드레싱 소스',
  '261126 애플파이.png': '애플 파이',
}
// Run 3 (12-06): recipes that had no photo yet.
const fillPairs3 = {
  '261201 크림뇨끼파스타 (2).png': '크림 파스타',
  '261206_닭윙 닭봉 치킨.png': '닭윙 닭봉 치킨',
}
// Run 4 (12-08): 대표님이 (1)번 사진을 지정함.
const fillPairs4 = {
  '261206 고등어 김치찜 (1).png': '고등어 김치찜',
}
// Run 5 (12-09): 새로 등록한 레시피 사진.
const fillPairs5 = {
  '261209_김치부침개.png': '김치전',
  '261209_두부강된장.png': '두부 강된장',
}
// Run 6 (12-12): 대표님이 보정해 올린 사진.
const fillPairs6 = {
  '261210 라구소스 파스타 보정.png': '라구 소스',
  '261211 애플크럼블치즈파이 보정.png': '애플 크럼블 치즈케이크',
}
// Run 7 (12-19): 261219 날짜로 올린 사진. 호두파이 파일은 사진 속 재료가 피칸이라 피칸파이.
const fillPairs7 = {
  '261219_김치볶음밥.png': '김치볶음밥',
  '261219_양송이버섯수프.png': '양송이 버섯 스프',
  '261219_옥수수치즈크림소보로빵.png': '옥수수 크림치즈 소보로빵',
  '261219_이북식닭다리찜.png': '이북식 찜닭',
  '261219_호두파이.png': '피칸파이',
}
// Run 8 (12-21): 261219~261221 날짜로 올린 사진.
const fillPairs8 = {
  '261219_유부초밥비빔밥.png': '유부초밥 비빔밥',
  '261220_그린커리.png': '그린커리',
  '261220_김치등갈비찜.png': '김치 등갈비찜',
  '261221_늙은호박죽.png': '늙은 호박죽',
}
// Run 9 (12-25): 오징어덮밥 파일은 대표님 지시로 오징어볶음에 연결.
const fillPairs9 = {
  '261218_오징어덮밥.png': '오징어볶음',
}
// Run 10 (12-25): 대표님이 채팅에 올린 카스테라 사진.
const fillPairs10 = {
  '261225_카스테라.webp': '카스테라',
}
// Run 11 (12-26): 바탕화면에 올린 261226 사진.
const fillPairs11 = {
  '261226_단팥호빵 (2).png': '단팥 호빵',
  '261226_시래기국.png': '시래기 된장국',
}
const replaceMode = process.argv.includes('--replace')
const pairs = replaceMode ? replacePairs : process.argv.includes('--run11') ? fillPairs11 : process.argv.includes('--run10') ? fillPairs10 : process.argv.includes('--run9') ? fillPairs9 : process.argv.includes('--run8') ? fillPairs8 : process.argv.includes('--run7') ? fillPairs7 : process.argv.includes('--run6') ? fillPairs6 : process.argv.includes('--run5') ? fillPairs5 : process.argv.includes('--run4') ? fillPairs4 : process.argv.includes('--run3') ? fillPairs3 : fillPairs

const recipes = await loadRecipes()
const byName = name => { const found = recipes.filter(recipe => recipe.nameKo === name); if (found.length !== 1) throw new Error(`Expected one recipe named ${name}, found ${found.length}`); return found[0] }

if (process.argv.includes('--save')) {
  const { default: sharp } = await import('sharp')
  mkdirSync(folder, { recursive: true })
  const plan = []
  for (const [file, name] of Object.entries(pairs)) {
    const recipe = byName(name)
    const webp = await sharp(readFileSync(new URL(file, source))).rotate().resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer()
    const output = `${recipe.id}-${createHash('sha1').update(webp).digest('hex').slice(0, 8)}.webp`
    writeFileSync(new URL(output, folder), webp)
    plan.push({ file, name, id: recipe.id, path: `/recipes/images/recipes/photos/${output}`, kb: Math.round(webp.length / 1024) })
  }
  writeFileSync(planFile, JSON.stringify(plan, null, 2))
  console.table(plan.map(({ name, kb }) => ({ name, kb })))
} else if (process.argv.includes('--apply')) {
  const plan = JSON.parse(readFileSync(planFile, 'utf8'))
  for (const { path } of plan) {
    const response = await fetch(`https://realbeginnerr.github.io${path}`)
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw new Error(`Not deployed yet: ${path}`)
  }
  const targets = plan.map(entry => ({ ...entry, recipe: byName(entry.name) }))
  const backup = backupFile('photo-folder')
  writeFileSync(backup, JSON.stringify(targets.map(target => target.recipe.document), null, 2))
  console.log(`Backup: ${backup.pathname}`)
  for (const { recipe, path, name } of targets) {
    const fields = recipe.document.fields
    const changed = {}
    const swap = value => { // unused in replace mode
      if (Array.isArray(value)) return value.map(swap)
      if (!value || typeof value !== 'object') return value
      if (typeof value.stringValue === 'string' && isDead(value.stringValue)) return { stringValue: path }
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, swap(child)]))
    }
    // Replace mode swaps the current main photo address wherever it appears (imageUrl and images[].url).
    const main = fields.imageUrl?.stringValue
    const target = replaceMode ? value => value === main : isDead
    const swapIn = value => {
      if (Array.isArray(value)) return value.map(swapIn)
      if (!value || typeof value !== 'object') return value
      if (typeof value.stringValue === 'string' && target(value.stringValue)) return { stringValue: path }
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, swapIn(child)]))
    }
    if (replaceMode && !main) throw new Error(`${name} has no main photo to replace`)
    for (const [key, value] of Object.entries(fields)) if (JSON.stringify(swapIn(value)) !== JSON.stringify(value)) changed[key] = swapIn(value)
    if (!Object.keys(changed).length) {
      if (recipe.images.length) throw new Error(`${name} already has a working photo`)
      changed.imageUrl = { stringValue: path }
    }
    const mask = Object.keys(changed).map(key => `updateMask.fieldPaths=${encodeURIComponent(key)}`).join('&')
    const response = await fetch(`${base}/recipes/${recipe.id}?${mask}&currentDocument.updateTime=${encodeURIComponent(recipe.document.updateTime)}`, { method: 'PATCH', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ fields: changed }) })
    if (!response.ok) throw new Error(`${name}: ${response.status} ${await response.text()}`)
    console.log(`Updated ${name}: ${Object.keys(changed).join(', ')}`)
  }
}
