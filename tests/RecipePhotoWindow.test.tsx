import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { RecipeDetailPage } from '../src/pages/RecipeDetailPage'
import { RecipePhotoPage } from '../src/pages/RecipePhotoPage'
import { LanguageProvider } from '../src/context/LanguageContext'

vi.mock('../src/context/AdminContext', () => ({ useAdmin: () => ({ isAdmin: false }) }))
vi.mock('../src/data/recipe', () => ({ recipes: [] }))
vi.mock('../src/services/taggedProductService', () => ({ loadTaggedProduct: vi.fn(async () => null) }))
vi.mock('../src/services/ingredientService', () => ({ loadIngredientsFromFirestore: vi.fn(async () => {}), getIngredientById: () => undefined }))
vi.mock('../src/services/recipeService', () => ({
  loadRecipesFromFirestore: vi.fn(async () => []),
  mergeStaticAndFirestoreRecipes: () => [{ id: 'photo', name: 'Photo', nameKo: '사진 점검', imageUrl: 'https://example.com/a.webp', imageUrls: ['https://example.com/b.webp'], items: [] }],
}))
vi.mock('../src/components/useIngredientColumnWidth', async () => { const { useRef } = await import('react'); return { useIngredientColumnWidth: () => useRef(null) } })
afterEach(() => { vi.restoreAllMocks() })

const renderAt = (path: string) => render(<MemoryRouter initialEntries={[path]}><LanguageProvider><Routes>
  <Route path="/recipe/:id" element={<RecipeDetailPage />} />
  <Route path="/recipe/:id/photo" element={<RecipePhotoPage />} />
</Routes></LanguageProvider></MemoryRouter>)

it('opens the photo in its own window for mouse users', async () => {
  const focus = vi.fn()
  const open = vi.spyOn(window, 'open').mockReturnValue({ focus } as unknown as Window)
  renderAt('/recipe/photo')
  fireEvent.click((await screen.findAllByRole('button', { name: '사진 점검 이미지 크게 보기' }))[0])
  expect(open).toHaveBeenCalledWith(expect.stringContaining('recipe/photo/photo?i=0'), 'recipe-photo', expect.stringContaining('popup'))
  expect(focus).toHaveBeenCalled()
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('keeps the in-page view on touch screens', async () => {
  const open = vi.spyOn(window, 'open')
  const media = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation(query => ({ ...media(query), matches: query === '(pointer: coarse)' }))
  renderAt('/recipe/photo')
  fireEvent.click((await screen.findAllByRole('button', { name: '사진 점검 이미지 크게 보기' }))[0])
  expect(await screen.findByRole('dialog')).toBeTruthy()
  expect(open).not.toHaveBeenCalled()
})

it('zooms with the plus and minus buttons and resets on the next photo', async () => {
  renderAt('/recipe/photo/photo?i=0')
  const zoomIn = await screen.findByRole('button', { name: '확대' })
  const zoomOut = screen.getByRole<HTMLButtonElement>('button', { name: '축소' })
  expect(zoomOut.disabled).toBe(true)
  fireEvent.click(zoomIn)
  expect(screen.getByText('125%')).toBeTruthy()
  fireEvent.click(zoomOut)
  expect(screen.getByText('100%')).toBeTruthy()
  fireEvent.click(zoomIn)
  fireEvent.click(screen.getByRole('button', { name: '다음 사진' }))
  expect(screen.getByText('100%')).toBeTruthy()
  expect(screen.getByText('2 / 2')).toBeTruthy()
})
