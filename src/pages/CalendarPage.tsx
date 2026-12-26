import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { useAdmin } from '../context/AdminContext'
import { recipes as staticRecipes } from '../data/recipe'
import { loadRecipesFromFirestore, mergeStaticAndFirestoreRecipes, setRecipesCookingDateInFirestore, updateRecipeCookingDatesInFirestore } from '../services/recipeService'
import { Toast, useToast } from '../components/feedback/Toast'
import { getRecipeDisplayName } from '../utils/displayNames'
import { recipeCookingDates, recipeCookingHistory } from '../utils/recipeCookingDates'
import type { Recipe } from '../types'
import { FoodImage } from '../components/FoodImage'
import { resolveRecipeImage } from '../utils/recipeImage'
import { CookingDateDialog } from '../components/calendar/CookingDateDialog'
import { PageIntro } from '../components/catalog/CatalogControls'
import { Button } from '../components/ui/button'
import { calendarDateKey, calendarMonthDays, calendarToday, shiftCalendarMonth } from '../utils/calendar'
import './CalendarPage.css'

type DragHandlers = { onDragStart: (event: DragEvent<HTMLAnchorElement>) => void; onDragEnd: () => void; dragging: boolean }

function CalendarRecipeLink({ recipe, drag }: { recipe: Recipe; drag?: DragHandlers }) {
  const { language } = useLanguage()
  const name = getRecipeDisplayName(recipe, language)
  const image = resolveRecipeImage(recipe)
  // Without a photo (or when it cannot be loaded) FoodImage shows the same placeholder as the recipe cards.
  const className = drag?.dragging ? 'is-dragging' : undefined
  return <Link to={`/recipe/${encodeURIComponent(recipe.id)}`} title={name} target="_blank" rel="noopener noreferrer" className={className} draggable={drag ? true : undefined} onDragStart={drag?.onDragStart} onDragEnd={drag?.onDragEnd}>
    <span className="calendar-recipe-thumbnail"><FoodImage src={image} alt="" /></span>
    <span className="calendar-recipe-name"><span className="calendar-recipe-name-text">{name}</span></span>
  </Link>
}

// `embedded` leaves out the page title: the recipe page shows the calendar as one of its two views.
// `filter` narrows what the days show; the registration dialog still offers every recipe.
export function CalendarPage({ embedded = false, filter }: { embedded?: boolean; filter?: (recipe: Recipe) => boolean } = {}) {
  const { language } = useLanguage()
  const { isAdmin } = useAdmin()
  const ko = language === 'ko'
  const [today, setToday] = useState(calendarToday)
  const [month, setMonth] = useState(() => shiftCalendarMonth(calendarToday(), 0))
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const { toast, showToast, closeToast } = useToast()
  const [dragging, setDragging] = useState<{ id: string; from: string } | null>(null)
  const [dropTarget, setDropTarget] = useState<string>()
  const recipesRef = useRef(recipes)
  recipesRef.current = recipes
  const moving = useRef(false)
  // Registration (admin only): `picked` is the tapped day that offers the add button, `adding` the day of the open dialog.
  const [picked, setPicked] = useState<string>()
  const [adding, setAdding] = useState<string>()
  // Recipes that exist only in the bundled data have no stored document to write to.
  const [storedIds, setStoredIds] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => {
    let active = true
    // Coming back from a recipe tab refreshes the records without blanking the calendar.
    setLoading(recipesRef.current.length === 0); setError(false)
    loadRecipesFromFirestore().then(documents => {
      if (active) setStoredIds(new Set(documents.map(document => document.id ?? '')))
      if (active) setRecipes(mergeStaticAndFirestoreRecipes(staticRecipes, documents).filter(recipe => isAdmin || !recipe.hidden))
    }).catch(() => { if (active) setError(true) }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [attempt, isAdmin])
  useEffect(() => {
    const update = () => setToday(calendarToday())
    const refresh = () => { update(); setAttempt(value => value + 1) }
    const interval = window.setInterval(update, 60_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh) }
  }, [])
  const recipesByDate = useMemo(() => {
    const result = new Map<string, Recipe[]>()
    for (const recipe of recipes.filter(value => filter?.(value) ?? true).sort((a, b) => getRecipeDisplayName(a, language).localeCompare(getRecipeDisplayName(b, language), language))) {
      for (const date of recipeCookingDates(recipe)) result.set(date, [...(result.get(date) ?? []), recipe])
    }
    return result
  }, [recipes, language, filter])
  const todayKey = calendarDateKey(today)
  const locale = ko ? 'ko-KR' : 'en-US'
  const monthLabel = new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', timeZone: 'UTC' }).format(month)
  const fullDate = (date: Date) => new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', timeZone: 'UTC' }).format(date)
  const days = calendarMonthDays(month)
  const weekdays = ko ? ['일', '월', '화', '수', '목', '금', '토'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  function goToday() { const value = calendarToday(); setToday(value); setMonth(shiftCalendarMonth(value, 0)) }
  const shortDate = (key: string) => new Intl.DateTimeFormat(locale, { month: 'long', day: 'numeric', weekday: 'short', timeZone: 'UTC' }).format(new Date(`${key}T00:00:00Z`))
  // Moves one cooking date of a recipe to another day (admin only). The card moves at once and goes back if saving fails.
  async function moveCooking(id: string, from: string, to: string, undo = false) {
    const recipe = recipesRef.current.find(value => value.id === id)
    if (!recipe || from === to || moving.current) return
    const nextDates = [...new Set([...recipeCookingDates(recipe).filter(date => date !== from), to])].sort()
    const changed = { ...recipe, ...recipeCookingHistory({ cookedDates: nextDates }) }
    moving.current = true
    setRecipes(current => current.map(value => value.id === id ? changed : value))
    try {
      await updateRecipeCookingDatesInFirestore(id, nextDates, recipe.revision ?? 0)
      setRecipes(current => current.map(value => value.id === id ? { ...value, revision: (recipe.revision ?? 0) + 1 } : value))
      const name = getRecipeDisplayName(recipe, language)
      moving.current = false
      showToast(ko ? `${name}: ${shortDate(from)} → ${shortDate(to)}로 옮겼어요.` : `${name}: moved ${shortDate(from)} → ${shortDate(to)}.`, 'success', undo ? undefined : { label: ko ? '되돌리기' : 'Undo', onClick: () => { void moveCooking(id, to, from, true) } })
    } catch {
      setRecipes(current => current.map(value => value.id === id ? recipe : value))
      showToast(ko ? '날짜를 옮기지 못했어요. 다시 시도해 주세요.' : 'Could not move the date. Please try again.', 'error')
    } finally { moving.current = false }
  }
  const applyDates = (changed: { id: string; cookedDates: string[]; revision: number }[]) => setRecipes(current => current.map(value => {
    const next = changed.find(item => item.id === value.id)
    return next ? { ...value, ...recipeCookingHistory(next), revision: next.revision } : value
  }))
  // A busy day is opened so that what was just added is visible.
  const showDay = (key: string) => setExpanded(current => new Set(current).add(key))
  async function register(ids: string[], date: string) {
    const changed = await setRecipesCookingDateInFirestore(ids, date, true)
    applyDates(changed); showDay(date); setAdding(undefined); setPicked(undefined)
    const added = changed.map(item => item.id)
    showToast(ko ? `${added.length}개를 ${shortDate(date)}에 등록했어요.` : `Added ${added.length} to ${shortDate(date)}.`, 'success', added.length ? { label: ko ? '되돌리기' : 'Undo', onClick: () => {
      setRecipesCookingDateInFirestore(added, date, false).then(applyDates).catch(() => showToast(ko ? '되돌리지 못했어요. 다시 시도해 주세요.' : 'Could not undo. Please try again.', 'error'))
    } } : undefined)
  }
  function created(recipe: Recipe, date: string) {
    setRecipes(current => [...current, recipe])
    setStoredIds(current => new Set(current).add(recipe.id))
    showDay(date); setAdding(undefined); setPicked(undefined)
    showToast(ko ? `${recipe.nameKo}: 새 레시피를 ${shortDate(date)}에 등록했어요.` : `${recipe.name}: added to ${shortDate(date)}.`, 'success')
  }
  const canRegister = isAdmin && !loading && !error
  const toggle = (key: string) => setExpanded(current => {
    const next = new Set(current)
    if (!next.delete(key)) next.add(key)
    return next
  })
  return <div className={embedded ? 'calendar-page calendar-page--embedded' : 'calendar-page'} lang={language}>
    {!embedded && <PageIntro title={ko ? '캘린더' : 'Calendar'} description="" backgroundImage={`${import.meta.env.BASE_URL}images/service/04.webp`} />}
    <div className="calendar-container calendar-content">
      <div className="calendar-toolbar">
        <h2 id="calendar-month" aria-live="polite">{monthLabel}</h2>
        <div className="calendar-navigation">
          <Button type="button" variant="outline" size="compact" onClick={goToday}>{ko ? '오늘' : 'Today'}</Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={ko ? '이전 달' : 'Previous month'} onClick={() => setMonth(current => shiftCalendarMonth(current, -1))}><ChevronLeft aria-hidden="true" /></Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label={ko ? '다음 달' : 'Next month'} onClick={() => setMonth(current => shiftCalendarMonth(current, 1))}><ChevronRight aria-hidden="true" /></Button>
        </div>
      </div>
      {loading && <p role="status">{ko ? '요리 기록을 불러오는 중입니다…' : 'Loading cooking records…'}</p>}
      {error && <div role="alert" className="calendar-load-error">{ko ? '요리 기록을 불러오지 못했습니다.' : 'Unable to load cooking records.'}<Button type="button" variant="outline" onClick={() => setAttempt(value => value + 1)}>{ko ? '다시 시도' : 'Retry'}</Button></div>}
      <table className="cooking-calendar" aria-labelledby="calendar-month" aria-busy={loading}>
        <thead><tr>{weekdays.map((day, index) => <th key={day} scope="col" className={index === 0 ? 'is-sunday' : index === 6 ? 'is-saturday' : ''}>{day}</th>)}</tr></thead>
        <tbody>{Array.from({ length: 6 }, (_, week) => <tr key={week}>{days.slice(week * 7, week * 7 + 7).map(date => {
          const key = calendarDateKey(date)
          const currentMonth = date.getUTCMonth() === month.getUTCMonth()
          const entries = !loading && !error ? recipesByDate.get(key) ?? [] : []
          const open = expanded.has(key)
          const canDrop = !!dragging && dragging.from !== key
          return <td key={key} className={[currentMonth ? '' : 'is-outside', canDrop && dropTarget === key ? 'is-drop-target' : ''].filter(Boolean).join(' ')}
            onClick={canRegister ? event => { if (!(event.target as HTMLElement).closest('a, button')) setPicked(key) } : undefined}
            onDragOver={canDrop ? event => { event.preventDefault(); event.dataTransfer.dropEffect = 'move'; if (dropTarget !== key) setDropTarget(key) } : undefined}
            onDragLeave={canDrop ? event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(undefined) } : undefined}
            onDrop={canDrop ? event => { event.preventDefault(); const { id, from } = dragging; setDragging(null); setDropTarget(undefined); void moveCooking(id, from, key) } : undefined}>
            <div className="calendar-day-header" aria-current={key === todayKey ? 'date' : undefined}>
              <span className="sr-only">{fullDate(date)}</span>
              <span aria-hidden="true" className={`calendar-day-number${key === todayKey ? ' is-today' : ''}`}>{date.getUTCDate()}</span>
              {canRegister && <button type="button" className="calendar-add-icon" aria-label={ko ? `${fullDate(date)} 요리 등록` : `Add cooking on ${fullDate(date)}`} onClick={() => setAdding(key)}>+</button>}
            </div>
            {!!entries.length && <ul className="calendar-day-recipes">{(open ? entries : entries.slice(0, 3)).map(recipe => <li key={recipe.id}><CalendarRecipeLink recipe={recipe} drag={isAdmin ? {
              dragging: dragging?.id === recipe.id && dragging.from === key,
              onDragStart: event => { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', recipe.id); setDragging({ id: recipe.id, from: key }) },
              onDragEnd: () => { setDragging(null); setDropTarget(undefined) },
            } : undefined} /></li>)}</ul>}
            {entries.length > 3 && <button type="button" className="calendar-more" aria-expanded={open} aria-label={ko ? `${fullDate(date)} 요리 ${entries.length}개 ${open ? '접기' : '모두 보기'}` : open ? `Show fewer recipes for ${fullDate(date)}` : `Show all ${entries.length} recipes for ${fullDate(date)}`} onClick={() => toggle(key)}>{open ? (ko ? '접기' : 'Show less') : (ko ? `+${entries.length - 3}개 더 보기` : `+${entries.length - 3} more`)}</button>}
            {canRegister && picked === key && <button type="button" className="calendar-add" aria-label={ko ? `${fullDate(date)} 요리 추가` : `Add cooking to ${fullDate(date)}`} onClick={() => setAdding(key)}>+ <span>{ko ? '요리 추가' : 'Add'}</span></button>}
          </td>
        })}</tr>)}</tbody>
      </table>
      {isAdmin && adding && <CookingDateDialog date={adding} dateLabel={shortDate(adding)} recipes={recipes.filter(recipe => recipe.catalog !== 'tea' && storedIds.has(recipe.id))}
        onClose={() => setAdding(undefined)} onRegister={ids => register(ids, adding)} onCreated={recipe => created(recipe, adding)} />}
      {toast && <Toast {...toast} onClose={closeToast} />}
    </div>
  </div>
}
