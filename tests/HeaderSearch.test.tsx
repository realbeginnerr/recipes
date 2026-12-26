import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { expect, it, vi } from 'vitest'
import { HeaderSearch } from '../src/components/HeaderSearch'
import { LanguageProvider } from '../src/context/LanguageContext'
import { cacheIngredient } from '../src/data/ingredientCache'

vi.mock('../src/data/recipe', () => ({ recipes: [] }))
vi.mock('../src/services/recipeService', () => ({
  loadRecipesFromFirestore: vi.fn(async () => [
    { id: 'kimchi', name: 'Kimchi stew', nameKo: '김치찌개', items: [] },
    { id: 'cake', name: 'Cake', nameKo: '케이크', items: [], memo: '김치 냄새가 배지 않게 둔다' },
    { id: 'secret', name: 'Secret', nameKo: '비밀 김치', items: [], hidden: true },
  ]),
  mergeStaticAndFirestoreRecipes: (_static: unknown, docs: unknown) => docs,
}))
vi.mock('../src/services/ingredientService', () => ({ loadIngredientsFromFirestore: vi.fn(async () => { cacheIngredient({ id: 'cabbage', name: 'Kimchi cabbage', nameKo: '김치 배추' } as never) }) }))
vi.mock('../src/context/AdminContext', () => ({ useAdmin: () => ({ isAdmin: false }) }))

function Where() {
  const { pathname, search } = useLocation()
  return <output data-testid="where">{pathname + decodeURIComponent(search)}</output>
}

it('finds recipes and ingredients from any page and applies the search on Enter', async () => {
  const user = userEvent.setup()
  render(<MemoryRouter initialEntries={['/calendar']}><LanguageProvider><HeaderSearch /><Where /></LanguageProvider></MemoryRouter>)
  const box = screen.getByRole('searchbox', { name: '통합 검색' })
  expect(box.getAttribute('placeholder')).toBe('검색어 입력')
  await user.type(box, '김치')
  expect((await screen.findByRole('link', { name: '김치찌개' })).getAttribute('href')).toBe('/recipe/kimchi')
  expect(screen.getByRole('link', { name: '케이크' })).toBeTruthy()
  expect(screen.getByRole('link', { name: '김치 배추' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: '비밀 김치' })).toBeNull()
  await user.keyboard('{Enter}')
  expect(screen.getByTestId('where').textContent).toBe('/recipes?q=김치')
  await user.clear(box)
  expect(screen.getByTestId('where').textContent).toBe('/recipes?view=list')
})
