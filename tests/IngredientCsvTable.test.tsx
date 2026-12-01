// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import { IngredientCsvTable } from '../src/components/IngredientCsvTable'
import { LanguageProvider } from '../src/context/LanguageContext'
import type { FirestoreIngredient } from '../src/services/ingredientService'

const admin = vi.hoisted(() => ({ isAdmin: false }))
vi.mock('../src/context/AdminContext', () => ({ useAdmin: () => admin }))

afterEach(() => { cleanup(); admin.isAdmin = false })

const make = (index: number): FirestoreIngredient => ({
  id: `item-${index}`, name: `item ${index}`, nameKo: `재료 ${String(index).padStart(2, '0')}`,
  baseAmount: 100, baseUnit: 'g', carbs: 20, protein: 10, fat: 5, gramsPerTbsp: 10,
} as FirestoreIngredient)

const show = (items: FirestoreIngredient[]) => <MemoryRouter><LanguageProvider><IngredientCsvTable ingredients={items} /></LanguageProvider></MemoryRouter>
const cells = (name: string) => within(screen.getByText(name).closest('tr')!).getAllByRole('cell').map(cell => cell.textContent)

it('recalculates macros and unit amounts from the typed grams', () => {
  render(show([make(1)]))
  const input = screen.getByRole('spinbutton', { name: '재료 01 g' })
  fireEvent.focus(input)
  fireEvent.change(input, { target: { value: '250' } })
  expect(cells('재료 01').slice(2, 6)).toEqual(['50', '25', '12.5', '25'])
  fireEvent.change(input, { target: { value: '' } })
  expect(cells('재료 01').slice(2, 5)).toEqual(['0', '0', '0'])
  fireEvent.blur(input)
  expect(cells('재료 01').slice(2, 5)).toEqual(['20', '10', '5'])
})

it('shows 20 rows per page and returns to the first page when the list changes', () => {
  const items = Array.from({ length: 45 }, (_, index) => make(index + 1))
  const view = render(show(items))
  expect(screen.getAllByRole('spinbutton')).toHaveLength(20)
  fireEvent.click(screen.getByRole('button', { name: '3페이지' }))
  expect(screen.getAllByRole('spinbutton')).toHaveLength(5)
  expect(screen.getByText('재료 45')).toBeDefined()
  view.rerender(show(items.slice(0, 30)))
  expect(screen.getByRole('button', { name: '1페이지' }).getAttribute('aria-current')).toBe('page')
  view.rerender(show(items.slice(0, 20)))
  expect(screen.queryByRole('navigation')).toBeNull()
})

it('links the name to the edit page in a new tab for administrators only', () => {
  const view = render(show([make(1)]))
  expect(screen.queryByRole('link')).toBeNull()
  admin.isAdmin = true
  view.rerender(show([make(1)]))
  const link = screen.getByRole('link', { name: '재료 01' })
  expect(link.getAttribute('href')).toBe('/ingredient/item-1/edit')
  expect(link.getAttribute('target')).toBe('_blank')
})
