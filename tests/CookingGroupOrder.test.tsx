import { useState } from 'react'
import { render, screen, fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { CookingGroupOrderEditor } from '../src/components/CookingGroupOrderEditor'
import { cookingGroupOrder, recipeCookingGroups } from '../src/utils/recipeCookingGroups'
import { ingredientById } from '../src/data/ingredientCache'

const items = [
  { ingredientId: 'a', defaultAmount: 10, defaultUnit: 'g', cookingGroup: '양념장' },
  { ingredientId: 'b', defaultAmount: 20, defaultUnit: 'g', cookingGroup: '반죽' },
  { ingredientId: 'c', defaultAmount: 30, defaultUnit: 'g', cookingGroup: '양념장' },
]
const rows = items.map(item => ({ ingredientId: item.ingredientId, amount: item.defaultAmount, unit: item.defaultUnit }))
describe('authored cooking group order', () => {
  it('uses appearance order by default and preserves ingredient indices with custom ordering', () => {
    expect(recipeCookingGroups(rows, items).map(group => group.name)).toEqual(['양념장', '반죽'])
    const groups = recipeCookingGroups(rows, items, ['반죽', '양념장'])
    expect(groups.map(group => group.name)).toEqual(['반죽', '양념장'])
    expect(groups[1].entries.map(entry => entry.index)).toEqual([2, 0])
    expect(groups[1].entries.map(entry => entry.row.amount)).toEqual([30, 10])
    expect(rows.map(row => row.amount)).toEqual([10, 20, 30])
  })
  it('drops removed groups, deduplicates, appends new groups and supports unnamed ingredients', () => {
    expect(cookingGroupOrder([...items, {}], ['삭제한 그룹', '반죽', '반죽'])).toEqual(['반죽', '양념장', ''])
  })
  it('allows moving groups in both directions without changing the ingredient array', () => {
    function Editor() {
      const [order, setOrder] = useState<string[]>([])
      return <CookingGroupOrderEditor items={items} order={order} onChange={setOrder} ko />
    }
    render(<Editor />)
    fireEvent.click(screen.getByRole('button', { name: '반죽 위로 이동' }))
    expect(screen.getAllByRole('listitem').map(item => item.textContent?.split('↑')[0])).toEqual(['1. 반죽', '2. 양념장'])
    fireEvent.click(screen.getByRole('button', { name: '반죽 아래로 이동' }))
    expect(screen.getAllByRole('listitem')[0].textContent).toContain('양념장')
    expect(items.map(item => item.ingredientId)).toEqual(['a', 'b', 'c'])
  })
})

it('sorts each unit by its own number within a group, without converting to grams', () => {
  const rows = [
    { ingredientId: 'water', amount: 700, unit: 'ml' },
    { ingredientId: 'garlic', amount: 2, unit: 'T' },
    { ingredientId: 'butter', amount: 30, unit: 'g' },
    { ingredientId: 'salt', amount: 1, unit: '꼬집' },
    { ingredientId: 'stock', amount: 3, unit: 'tbsp' },
    { ingredientId: 'rice', amount: 150, unit: 'g' },
    { ingredientId: 'onion', amount: 1, unit: '개' },
    { ingredientId: 'water', amount: 5, unit: 't' },
    { ingredientId: 'green', amount: 30, unit: 'g' },
  ]
  const items = rows.map(row => ({ ingredientId: row.ingredientId, defaultAmount: row.amount, defaultUnit: row.unit, cookingGroup: '양념' }))
  expect(recipeCookingGroups(rows, items)[0].entries.map(entry => entry.index)).toEqual([5, 2, 8, 0, 4, 1, 7, 6, 3])
})
