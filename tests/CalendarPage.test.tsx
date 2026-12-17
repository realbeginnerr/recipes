import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CalendarPage } from '../src/pages/CalendarPage'
import { calendarDateKey, calendarMonthDays, calendarToday, shiftCalendarMonth } from '../src/utils/calendar'
import { loadRecipesFromFirestore, saveRecipeToFirestore, setRecipesCookingDateInFirestore, updateRecipeCookingDatesInFirestore } from '../src/services/recipeService'
import type { Recipe } from '../src/types'

vi.mock('../src/context/LanguageContext', () => ({ useLanguage: () => ({ language: 'ko' }), useUiCopy: () => (text: string) => text }))
const admin = vi.hoisted(() => ({ isAdmin: false }))
vi.mock('../src/context/AdminContext', () => ({ useAdmin: () => admin }))
vi.mock('../src/services/recipeService', () => ({ loadRecipesFromFirestore: vi.fn(), updateRecipeCookingDatesInFirestore: vi.fn(), setRecipesCookingDateInFirestore: vi.fn(), saveRecipeToFirestore: vi.fn(), mergeStaticAndFirestoreRecipes: (_static: Recipe[], documents: Recipe[]) => documents }))
beforeEach(() => { vi.clearAllMocks(); admin.isAdmin = false; vi.mocked(loadRecipesFromFirestore).mockResolvedValue([]); vi.mocked(updateRecipeCookingDatesInFirestore).mockResolvedValue(undefined) })
afterEach(() => vi.useRealTimers())
const dayCell = (date: RegExp) => screen.getByText(date, { selector: '.sr-only' }).closest('td')!
async function showCalendar() { await act(async () => { render(<MemoryRouter><CalendarPage /></MemoryRouter>) }) }

it('includes leap days, complete weeks, and correct year boundaries', () => {
  const days = calendarMonthDays(new Date('2024-02-01T00:00:00Z'))
  expect(days).toHaveLength(42)
  expect(days[0].getUTCDay()).toBe(0)
  expect(days.at(-1)?.getUTCDay()).toBe(6)
  expect(days.map(calendarDateKey)).toContain('2024-02-29')
  expect(new Set(days.map(calendarDateKey)).size).toBe(42)
  expect(calendarDateKey(shiftCalendarMonth(new Date('2026-12-31T00:00:00Z'), 1))).toBe('2027-01-01')
  expect(calendarDateKey(shiftCalendarMonth(new Date('2026-01-01T00:00:00Z'), -1))).toBe('2025-12-01')
})

it('uses the Seoul date at midnight rather than the execution host timezone', () => {
  expect(calendarDateKey(calendarToday(new Date('2026-11-10T14:59:59Z')))).toBe('2026-11-10')
  expect(calendarDateKey(calendarToday(new Date('2026-11-10T15:00:00Z')))).toBe('2026-11-11')
})

it('navigates months and returns to today without writing records', async () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  await showCalendar()
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2026년 11월')
  expect(dayCell(/2026년 11월 10일/).querySelector('[aria-current="date"]')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2026년 12월')
  fireEvent.click(screen.getByRole('button', { name: '다음 달' }))
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2027년 1월')
  fireEvent.click(screen.getByRole('button', { name: '오늘' }))
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('2026년 11월')
  expect(screen.queryByRole('button', { name: /등록|저장/ })).toBeNull()
})

it('shows a recipe on every cooking date, includes legacy dates, and links to details', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  const base = { name: 'Shrimp udon', nameKo: '새우 볶음 우동', imageUrl: '', items: [], createdAt: 1 }
  vi.mocked(loadRecipesFromFirestore).mockResolvedValue([
    { ...base, id: 'udon', cookedDates: ['2026-11-10', '2026-01-01', '2026-11-10'] },
    { ...base, id: 'legacy', nameKo: '기존 날짜 요리', lastCookedAt: '2026-11-10' },
    { ...base, id: 'hidden', nameKo: '비공개 요리', hidden: true, cookedDates: ['2026-11-10'] },
    { ...base, id: 'cleared', nameKo: '기록 지운 요리', cookedDates: [], lastCookedAt: '2026-11-10' },
  ] as never)
  await showCalendar()
  const cell = dayCell(/2026년 11월 10일/)
  expect(within(cell).getAllByRole('link', { name: '새우 볶음 우동' })).toHaveLength(1)
  expect(within(cell).getByRole('link', { name: '새우 볶음 우동' }).getAttribute('href')).toBe('/recipe/udon')
  expect(within(cell).getByRole('link', { name: '새우 볶음 우동' }).getAttribute('target')).toBe('_blank')
  expect(within(cell).getByRole('link', { name: '기존 날짜 요리' })).toBeTruthy()
  expect(screen.queryByText('비공개 요리')).toBeNull()
  expect(screen.queryByText('기록 지운 요리')).toBeNull()
  for (let i = 0; i < 10; i++) fireEvent.click(screen.getByRole('button', { name: '이전 달' }))
  const january = dayCell(/2026년 1월 1일/)
  expect(within(january).getByRole('link', { name: '새우 볶음 우동' })).toBeTruthy()
})

it('refreshes cooking records when returning from an edit screen', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  const recipe = { id: 'test', name: 'Test', nameKo: '테스트 요리', imageUrl: '', items: [], cookedDates: ['2026-11-10'] }
  vi.mocked(loadRecipesFromFirestore).mockResolvedValueOnce([recipe] as never).mockResolvedValueOnce([{ ...recipe, cookedDates: [] }] as never)
  await showCalendar()
  expect(screen.getAllByRole('link', { name: '테스트 요리' }).length).toBeGreaterThan(0)
  await act(async () => { fireEvent(window, new Event('focus')) })
  expect(screen.queryByRole('link', { name: '테스트 요리' })).toBeNull()
})

it('reports a failed load and supports retry', async () => {
  vi.mocked(loadRecipesFromFirestore).mockRejectedValueOnce(new Error('offline'))
  await showCalendar()
  expect(screen.getByRole('alert')).toBeTruthy()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '다시 시도' })) })
  expect(screen.queryByRole('alert')).toBeNull()
})

it('keeps the same card and name band when the photo cannot load', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  const recipe = { id: 'photo', name: 'Photo', nameKo: 'photo dish', imageUrl: 'https://example.com/photo.jpg', items: [], cookedDates: ['2026-11-10'] }
  vi.mocked(loadRecipesFromFirestore).mockResolvedValueOnce([recipe] as never)
  await showCalendar()
  const cell = dayCell(/2026.* 11.* 10/)
  const link = within(cell).getByRole('link', { name: 'photo dish' })
  fireEvent.error(link.querySelector('img')!)
  expect(link.querySelector('img')).toBeNull()
  expect(link.querySelector('.calendar-recipe-thumbnail')).toBeTruthy()
  expect(link.querySelector('.calendar-recipe-name')?.textContent).toBe('photo dish')
  expect(link.textContent).toBe('photo dish')
})

it('expands a busy day inside its own cell and folds it again', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  vi.mocked(loadRecipesFromFirestore).mockResolvedValueOnce(Array.from({ length: 5 }, (_, i) => ({ id: `r${i}`, name: `Dish ${i}`, nameKo: `요리 ${i}`, imageUrl: '', items: [], cookedDates: ['2026-11-10'] })) as never)
  await showCalendar()
  const cell = dayCell(/2026년 11월 10일/)
  expect(within(cell).getAllByRole('link')).toHaveLength(3)
  fireEvent.click(within(cell).getByRole('button', { name: /5개 모두 보기/ }))
  expect(within(cell).getAllByRole('link')).toHaveLength(5)
  fireEvent.click(within(cell).getByRole('button', { name: /접기/ }))
  expect(within(cell).getAllByRole('link')).toHaveLength(3)
})

const dish = { id: 'dish', name: 'Dish', nameKo: 'moving dish', imageUrl: '', items: [], revision: 3, cookedDates: ['2026-11-10', '2026-11-20'] }
const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
async function dragDish(from: RegExp, to: RegExp) {
  const card = within(dayCell(from)).getByRole('link', { name: 'moving dish' })
  fireEvent.dragStart(card, { dataTransfer })
  const target = dayCell(to)
  fireEvent.dragOver(target, { dataTransfer })
  await act(async () => { fireEvent.drop(target, { dataTransfer }) })
}

it('lets only the admin drag a card to another day and saves the moved date', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  vi.mocked(loadRecipesFromFirestore).mockResolvedValue([dish] as never)
  await showCalendar()
  expect(within(dayCell(/2026년 11월 10일/)).getByRole('link', { name: 'moving dish' }).getAttribute('draggable')).toBeNull()
  vi.useRealTimers()
  cleanup()
  admin.isAdmin = true
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  await showCalendar()
  await dragDish(/2026년 11월 10일/, /2026년 11월 12일/)
  expect(updateRecipeCookingDatesInFirestore).toHaveBeenCalledTimes(1)
  expect(vi.mocked(updateRecipeCookingDatesInFirestore).mock.calls[0]).toEqual(['dish', ['2026-11-12', '2026-11-20'], 3])
  expect(within(dayCell(/2026년 11월 12일/)).getByRole('link', { name: 'moving dish' })).toBeTruthy()
  expect(within(dayCell(/2026년 11월 10일/)).queryByRole('link', { name: 'moving dish' })).toBeNull()
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '되돌리기' })) })
  expect(vi.mocked(updateRecipeCookingDatesInFirestore).mock.calls[1]).toEqual(['dish', ['2026-11-10', '2026-11-20'], 4])
})

it('merges into a day already cooked and puts the card back when saving fails', async () => {
  admin.isAdmin = true
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  vi.mocked(loadRecipesFromFirestore).mockResolvedValue([dish] as never)
  vi.mocked(updateRecipeCookingDatesInFirestore).mockRejectedValueOnce(new Error('offline'))
  await showCalendar()
  await dragDish(/2026년 11월 10일/, /2026년 11월 12일/)
  expect(screen.getByRole('alert').textContent).toContain('옮기지 못했어요')
  expect(within(dayCell(/2026년 11월 10일/)).getByRole('link', { name: 'moving dish' })).toBeTruthy()
  expect(within(dayCell(/2026년 11월 12일/)).queryByRole('link', { name: 'moving dish' })).toBeNull()
  await dragDish(/2026년 11월 10일/, /2026년 11월 20일/)
  expect(vi.mocked(updateRecipeCookingDatesInFirestore).mock.calls[1]).toEqual(['dish', ['2026-11-20'], 3])
})

const stored = [
  { id: 'old', name: 'Old', nameKo: '오래된 요리', imageUrl: '', items: [], revision: 1, cookedDates: ['2026-01-05'] },
  { id: 'new', name: 'New', nameKo: '최근 요리', imageUrl: '', items: [], revision: 2, cookedDates: ['2026-11-05'] },
  { id: 'there', name: 'There', nameKo: '이미 있는 요리', imageUrl: '', items: [], revision: 1, cookedDates: ['2026-11-12'] },
]
async function openRegistration() {
  admin.isAdmin = true
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  vi.mocked(loadRecipesFromFirestore).mockResolvedValue(stored as never)
  await showCalendar()
  vi.useRealTimers()
  fireEvent.click(dayCell(/2026년 11월 12일/))
  await act(async () => { fireEvent.click(within(dayCell(/2026년 11월 12일/)).getByRole('button', { name: /요리 추가/ })) })
  return screen.getByRole('dialog')
}

it('offers no registration to visitors', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-11-10T01:00:00Z'))
  await showCalendar()
  fireEvent.click(dayCell(/2026년 11월 12일/))
  expect(screen.queryByRole('button', { name: /요리 (등록|추가)/ })).toBeNull()
})

it('lets the admin register several recipes on a tapped day and undo it', async () => {
  vi.mocked(setRecipesCookingDateInFirestore).mockImplementation(async (ids, date, cooked) => ids.map(id => ({ id, cookedDates: cooked ? [date] : [], revision: 9 })))
  const dialog = await openRegistration()
  const boxes = within(dialog).getAllByRole('checkbox') as HTMLInputElement[]
  // Longest not cooked first; the one already on this day is checked and locked.
  expect(boxes.map(box => box.closest('label')!.querySelector('.cooking-dialog__name')!.textContent)).toEqual(['오래된 요리', '최근 요리', '이미 있는 요리'])
  expect(boxes[2].disabled).toBe(true)
  fireEvent.click(boxes[0]); fireEvent.click(boxes[1])
  await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '2개 등록' })) })
  expect(setRecipesCookingDateInFirestore).toHaveBeenCalledWith(['old', 'new'], '2026-11-12', true)
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(within(dayCell(/2026년 11월 12일/)).getAllByRole('link')).toHaveLength(3)
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: '되돌리기' })) })
  expect(setRecipesCookingDateInFirestore).toHaveBeenLastCalledWith(['old', 'new'], '2026-11-12', false)
  expect(within(dayCell(/2026년 11월 12일/)).getAllByRole('link')).toHaveLength(1)
})

it('keeps the dialog open when saving fails', async () => {
  vi.mocked(setRecipesCookingDateInFirestore).mockRejectedValueOnce(new Error('offline'))
  const dialog = await openRegistration()
  fireEvent.click(within(dialog).getAllByRole('checkbox')[0])
  await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '1개 등록' })) })
  expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain('등록하지 못했어요')
})

it('adds a new recipe from the search text and registers it on that day', async () => {
  vi.mocked(saveRecipeToFirestore).mockResolvedValue('made')
  const dialog = await openRegistration()
  fireEvent.change(within(dialog).getByRole('searchbox'), { target: { value: '새 국수' } })
  expect(within(dialog).queryAllByRole('checkbox')).toHaveLength(0)
  fireEvent.click(within(dialog).getByRole('button', { name: '+ 새 레시피 추가' }))
  await act(async () => { fireEvent.click(within(dialog).getByRole('button', { name: '추가하고 이 날짜에 등록' })) })
  expect(vi.mocked(saveRecipeToFirestore).mock.calls[0][0]).toMatchObject({ nameKo: '새 국수', categories: ['한식'], items: [], cookedDates: ['2026-11-12'] })
  expect(within(dayCell(/2026년 11월 12일/)).getByRole('link', { name: '새 국수' }).getAttribute('href')).toBe('/recipe/made')
})
