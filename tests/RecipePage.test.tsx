import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RecipePage } from '../src/pages/RecipePage'
import { LanguageProvider } from '../src/context/LanguageContext'
import { SearchProvider } from '../src/context/SearchContext'

const fixtures = vi.hoisted(() => Array.from({ length: 95 }, (_, i) => ({
  id: `recipe-${i}`, name: `Dish ${i}`, nameKo: `요리 ${i}`, imageUrl: '', items: [], categories: ['한식'], ...(i < 3 ? { cookedDates: ['2026-12-01'] } : {}),
})))
vi.mock('../src/data/recipe', () => ({ recipes: [] }))
vi.mock('../src/services/recipeService', () => ({ loadRecipesFromFirestore: vi.fn(async () => fixtures), mergeStaticAndFirestoreRecipes: (_static: unknown, docs: unknown) => docs }))
vi.mock('../src/services/ingredientService', () => ({ loadIngredientsFromFirestore: vi.fn(async () => {}) }))
vi.mock('../src/services/productService', () => ({ loadProducts: vi.fn(async () => []) }))
vi.mock('../src/context/AdminContext', () => ({ useAdmin: () => ({ isAdmin: false }) }))
vi.mock('../src/components/AddPageAccessProvider', () => ({ useAddPageAccess: () => ({ requestAccess: vi.fn() }) }))
vi.mock('../src/utils/analytics', () => ({ trackRecipeView: vi.fn() }))

beforeEach(() => sessionStorage.clear())
afterEach(() => vi.restoreAllMocks())
it.each([false, true])('adds one batch of rows only on click and preserves earlier cards (desktop=%s)', async desktop => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: desktop, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  const observer = vi.fn()
  vi.stubGlobal('IntersectionObserver', observer)
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  const batch = desktop ? 40 : 10
  const cards = () => screen.getAllByRole('link', { name: /^요리 \d+$/ })
  await screen.findByRole('button', { name: '레시피 더 보기' })
  expect(cards()).toHaveLength(batch)
  expect(cards()[0].getAttribute('href')).toBe('/recipe/recipe-0')
  expect(screen.queryByRole('button', { name: /^요리 \d+$/ })).toBeNull()
  fireEvent.scroll(window)
  expect(cards()).toHaveLength(batch)
  expect(observer).not.toHaveBeenCalled()
  const first = cards()[0]
  fireEvent.click(screen.getByRole('button', { name: '레시피 더 보기' }))
  expect(cards()).toHaveLength(batch * 2)
  expect(cards()[0]).toBe(first)
  while (screen.queryByRole('button', { name: '레시피 더 보기' })) fireEvent.click(screen.getByRole('button', { name: '레시피 더 보기' }))
  expect(cards()).toHaveLength(95)
  vi.unstubAllGlobals()
})

async function choose(chip: string) {
  fireEvent.click(screen.getByRole('button', { name: '필터', exact: true }))
  fireEvent.click(await screen.findByRole('button', { name: chip, exact: true }))
  fireEvent.click(screen.getByRole('button', { name: '완료' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
}
function ReturnFromDetail() {
  const navigate = useNavigate()
  return <button onClick={() => navigate(-1)}>목록으로 뒤로</button>
}
it('restores category, expanded cards and scroll after returning from detail', async () => {
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  vi.spyOn(window, 'scrollY', 'get').mockReturnValue(420)
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><Routes>
    <Route path="/recipes" element={<RecipePage />} />
    <Route path="/recipe/:id" element={<ReturnFromDetail />} />
  </Routes></SearchProvider></LanguageProvider></MemoryRouter>)
  await screen.findByRole('button', { name: '레시피 더 보기' })
  await choose('한식')
  fireEvent.click(screen.getByRole('button', { name: '레시피 더 보기' }))
  const count = screen.getAllByRole('link', { name: /^요리 \d+$/ }).length
  fireEvent.click(screen.getAllByRole('link', { name: /^요리 \d+$/ })[0])
  fireEvent.click(await screen.findByRole('button', { name: '목록으로 뒤로' }))
  await screen.findByRole('button', { name: '레시피 더 보기' })
  expect(screen.getByRole('button', { name: '한식 해제' })).toBeTruthy()
  expect(screen.getAllByRole('link', { name: /^요리 \d+$/ })).toHaveLength(count)
  await waitFor(() => expect(scroll).toHaveBeenCalledWith(0, 420))
})

it('filters by cooked and not-yet-cooked recipes', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  await screen.findByRole('button', { name: '레시피 더 보기' })
  await choose('요리 해봤던 것')
  await waitFor(() => expect(screen.getAllByRole('link', { name: /^요리 \d+$/ })).toHaveLength(3))
  expect(screen.getAllByRole('link', { name: /^요리 \d+$/ }).map(link => link.getAttribute('href')).sort()).toEqual(['/recipe/recipe-0', '/recipe/recipe-1', '/recipe/recipe-2'])
  fireEvent.click(screen.getByRole('button', { name: '요리 해봤던 것 해제' }))
  await choose('아직 요리 전')
  await waitFor(() => expect(screen.queryByRole('link', { name: '요리 0' })).toBeNull())
  expect(screen.getByRole('link', { name: '요리 3' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '아직 요리 전 해제' }))
  expect(screen.getByRole('button', { name: '전체', exact: true }).getAttribute('aria-pressed')).toBe('true')
  await waitFor(() => expect(screen.getByRole('link', { name: '요리 0' })).toBeTruthy())
})

it('offers oldest-cooked instead of registration-date sorts, keeping never-cooked recipes last', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  Object.assign(fixtures[4], { lastCookedAt: '2026-12-01' })
  Object.assign(fixtures[5], { lastCookedAt: '2026-11-01' })
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  await screen.findByRole('button', { name: '레시피 더 보기' })
  const user = userEvent.setup()
  await user.click(screen.getByRole('combobox', { name: '레시피 정렬' }))
  expect((await screen.findAllByRole('option')).map(option => option.textContent)).toEqual(['최근 요리순', '옛날 요리순', 'ㄱ→ㅎ', 'ㅎ→ㄱ'])
  await user.click(screen.getByRole('option', { name: '옛날 요리순' }))
  await waitFor(() => expect(screen.getAllByRole('link', { name: /^요리 \d+$/ })[0].getAttribute('href')).toBe('/recipe/recipe-5'))
  expect(screen.getAllByRole('link', { name: /^요리 \d+$/ }).slice(0, 5).map(link => link.getAttribute('href'))).toEqual(['/recipe/recipe-5', '/recipe/recipe-4', '/recipe/recipe-0', '/recipe/recipe-1', '/recipe/recipe-2'])
})

it('shows only recipes without cooking dates when the checkbox is on', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  await screen.findByRole('button', { name: '레시피 더 보기' })
  const box = screen.getByRole('checkbox', { name: '요리 날짜 없는 것만 보기' })
  fireEvent.click(box)
  await waitFor(() => expect(screen.queryByRole('link', { name: '요리 0' })).toBeNull())
  expect(screen.getByRole('status').textContent).toContain('90')
  fireEvent.click(box)
  await waitFor(() => expect(screen.getByRole('status').textContent).toContain('95'))
})

it('opens on the cooking calendar, switches to the list, and keeps search results as a list', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  const show = (path: string) => render(<MemoryRouter initialEntries={[path]}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  const first = show('/recipes')
  expect(await screen.findByRole('table')).toBeTruthy()
  // The control row is the same in both views.
  for (const [role, name] of [['checkbox', '요리 날짜 없는 것만 보기'], ['button', '필터'], ['button', '전체'], ['combobox', '레시피 정렬']] as const) expect(await screen.findByRole(role, { name, exact: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '목록으로 보기' }))
  expect(await screen.findByRole('checkbox', { name: '요리 날짜 없는 것만 보기' })).toBeTruthy()
  expect(screen.queryByRole('table')).toBeNull()
  first.unmount()
  show('/recipes?q=요리 1')
  await screen.findByRole('link', { name: '요리 1' })
  expect(screen.queryByRole('table')).toBeNull()
})

it('shows only photos and names in the photo view', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  await screen.findByRole('button', { name: '레시피 더 보기' })
  fireEvent.click(screen.getByRole('button', { name: '사진만 보기' }))
  expect(screen.getByRole('button', { name: '사진만 보기' }).getAttribute('aria-pressed')).toBe('true')
  // None of these recipes has a photo, so the gallery stays empty.
  expect(screen.queryByRole('link', { name: '요리 1' })).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
})

it('applies popup filters only when 완료 is pressed', async () => {
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ matches: true, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false }))
  render(<MemoryRouter initialEntries={['/recipes?view=list']}><LanguageProvider><SearchProvider><RecipePage /></SearchProvider></LanguageProvider></MemoryRouter>)
  await screen.findByRole('button', { name: '레시피 더 보기' })
  fireEvent.click(screen.getByRole('button', { name: '필터', exact: true }))
  fireEvent.click(await screen.findByRole('button', { name: '요리 해봤던 것', exact: true }))
  expect(screen.queryByRole('button', { name: '요리 해봤던 것 해제', hidden: true })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Close' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.getByRole('button', { name: '전체', exact: true }).getAttribute('aria-pressed')).toBe('true')
  await choose('요리 해봤던 것')
  expect(screen.getByRole('button', { name: '요리 해봤던 것 해제' })).toBeTruthy()
})

