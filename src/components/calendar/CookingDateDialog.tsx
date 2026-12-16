import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog'
import { useLanguage } from '../../context/LanguageContext'
import { saveRecipeToFirestore } from '../../services/recipeService'
import { getRecipeDisplayName } from '../../utils/displayNames'
import { categoryEnglish, recipeCategories, type RecipeCategory } from '../../utils/recipeCategory'
import { recipeCookingDates } from '../../utils/recipeCookingDates'
import { duplicateRecipeNameFields, duplicateRecipeNameMessage } from '../../utils/recipeNameValidation'
import type { Recipe } from '../../types'
import './CookingDateDialog.css'

const categoryOptions = recipeCategories.filter(value => value !== '전체' && value !== '차')

type Props = {
  date: string
  dateLabel: string
  recipes: Recipe[]
  onClose: () => void
  // Saves the checked recipes; rejects when saving fails so the dialog stays open.
  onRegister: (ids: string[]) => Promise<void>
  onCreated: (recipe: Recipe) => void
}

// Admin-only: the calendar renders this dialog only for a signed-in admin, and Firestore rules reject other writes.
export function CookingDateDialog({ date, dateLabel, recipes, onClose, onRegister, onCreated }: Props) {
  const { language } = useLanguage()
  const ko = language === 'ko'
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<RecipeCategory>('한식')
  const [link, setLink] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)
  const listRef = useRef<HTMLUListElement>(null)

  const needle = query.trim().toLowerCase()
  // Recipes not cooked for the longest time come first; never cooked ones lead.
  const options = recipes
    .filter(recipe => !needle || [recipe.nameKo, recipe.name, getRecipeDisplayName(recipe, 'en')].some(value => value.toLowerCase().includes(needle)))
    .map(recipe => ({ recipe, label: getRecipeDisplayName(recipe, language), dates: recipeCookingDates(recipe) }))
    .sort((a, b) => (a.dates.at(-1) ?? '').localeCompare(b.dates.at(-1) ?? '') || a.label.localeCompare(b.label, language))

  const lastCooked = (value?: string) => value
    ? `${ko ? '마지막' : 'Last'} ${new Intl.DateTimeFormat(ko ? 'ko-KR' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))}`
    : ko ? '기록 없음' : 'Never cooked'

  async function run(action: () => Promise<void>, failure: string) {
    if (busy.current) return
    busy.current = true; setSaving(true); setError('')
    try { await action() }
    catch (reason) { setError(duplicateRecipeNameFields(reason).length ? duplicateRecipeNameMessage : failure) }
    finally { busy.current = false; setSaving(false) }
  }

  const register = () => run(() => onRegister([...selected]), ko ? '등록하지 못했어요. 다시 시도해 주세요.' : 'Could not register. Please try again.')

  function create(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    const url = link.trim()
    if (!trimmed) { setError(ko ? '레시피 이름을 입력해 주세요.' : 'Enter a recipe name.'); return }
    if (url && !/^https?:\/\/\S+$/.test(url)) { setError(ko ? '링크는 http:// 또는 https://로 시작해야 해요.' : 'The link must start with http:// or https://.'); return }
    void run(async () => {
      const data = { name: trimmed, nameKo: trimmed, categories: [category], imageUrl: '', memo: '', tasteRating: 4, divisionCount: 4, items: [], sideItems: [], cookedDates: [date], lastCookedAt: date, ...(url ? { link: url } : {}) }
      const id = await saveRecipeToFirestore(data)
      onCreated({ ...data, id, imageUrls: [], revision: 1, createdAt: Date.now() })
    }, ko ? '레시피를 추가하지 못했어요. 다시 시도해 주세요.' : 'Could not add the recipe. Please try again.')
  }

  function moveFocus(event: KeyboardEvent<HTMLElement>) {
    const boxes = [...(listRef.current?.querySelectorAll<HTMLInputElement>('input:not(:disabled)') ?? [])]
    const index = boxes.indexOf(event.target as HTMLInputElement)
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const next = index < 0 ? 0 : index + (event.key === 'ArrowDown' ? 1 : -1)
      boxes[Math.max(0, Math.min(boxes.length - 1, next))]?.focus()
    } else if (event.key === 'Enter' && index >= 0) {
      event.preventDefault()
      boxes[index].click()
    }
  }

  const toggle = (id: string) => setSelected(current => {
    const next = new Set(current)
    if (!next.delete(id)) next.add(id)
    return next
  })

  return <Dialog open onOpenChange={open => { if (!open && !busy.current) onClose() }}>
    <DialogContent className="cooking-dialog top-auto bottom-0 max-w-full translate-y-0 rounded-b-none sm:top-1/2 sm:bottom-auto sm:max-w-md sm:-translate-y-1/2 sm:rounded-b-xl" lang={language}>
      <DialogHeader>
        <DialogTitle>{ko ? `${dateLabel} ${creating ? '새 레시피' : '요리 등록'}` : `${creating ? 'New recipe' : 'Add cooking'} · ${dateLabel}`}</DialogTitle>
      </DialogHeader>
      {creating ? <form className="cooking-dialog__form" onSubmit={create} noValidate>
        <label>{ko ? '이름' : 'Name'}<Input autoFocus value={name} onChange={event => setName(event.target.value)} /></label>
        <label>{ko ? '카테고리' : 'Category'}<select value={category} onChange={event => setCategory(event.target.value as RecipeCategory)}>{categoryOptions.map(value => <option key={value} value={value}>{ko ? value : categoryEnglish[value]}</option>)}</select></label>
        <label>{ko ? '링크 (선택)' : 'Link (optional)'}<Input type="url" value={link} onChange={event => setLink(event.target.value)} /></label>
        <p className="cooking-dialog__hint">{ko ? '재료와 순서는 나중에 레시피 수정에서 채워 주세요.' : 'Add ingredients and steps later from the recipe edit screen.'}</p>
        {error && <p role="alert" className="cooking-dialog__error">{error}</p>}
        <div className="cooking-dialog__actions">
          <Button type="button" variant="outline" disabled={saving} onClick={() => { setCreating(false); setError('') }}>{ko ? '목록으로' : 'Back'}</Button>
          <Button type="submit" disabled={saving}>{saving ? (ko ? '저장 중…' : 'Saving…') : (ko ? '추가하고 이 날짜에 등록' : 'Add and register')}</Button>
        </div>
      </form> : <div className="cooking-dialog__picker" onKeyDown={moveFocus}>
        <Input type="search" autoFocus aria-label={ko ? '레시피 검색' : 'Search recipes'} placeholder={ko ? '레시피 검색' : 'Search recipes'} value={query} onChange={event => setQuery(event.target.value)} />
        <ul ref={listRef} className="cooking-dialog__list">
          {options.map(({ recipe, label, dates }) => {
            const already = dates.includes(date)
            return <li key={recipe.id}><label>
              <input type="checkbox" checked={already || selected.has(recipe.id)} disabled={already || saving} onChange={() => toggle(recipe.id)} />
              <span className="cooking-dialog__name">{label}</span>
              <span className="cooking-dialog__meta">{(recipe.categories ?? []).map(value => ko ? value : categoryEnglish[value]).join(', ')} · {already ? (ko ? '등록됨' : 'Added') : lastCooked(dates.at(-1))}</span>
            </label></li>
          })}
        </ul>
        {!options.length && <p role="status" className="cooking-dialog__hint">{ko ? '검색 결과가 없어요.' : 'No matching recipes.'}</p>}
        <Button type="button" variant="ghost" disabled={saving} onClick={() => { setName(query.trim()); setCreating(true); setError('') }}>{ko ? '+ 새 레시피 추가' : '+ New recipe'}</Button>
        {error && <p role="alert" className="cooking-dialog__error">{error}</p>}
        <Button type="button" disabled={!selected.size || saving} onClick={() => void register()}>{saving ? (ko ? '저장 중…' : 'Saving…') : (ko ? `${selected.size}개 등록` : `Register ${selected.size}`)}</Button>
      </div>}
    </DialogContent>
  </Dialog>
}
