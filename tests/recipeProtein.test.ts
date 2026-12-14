import { afterEach, expect, it } from 'vitest'
import { ingredientById } from '../src/data/ingredientCache'
import { recipeHasProtein } from '../src/utils/recipeProtein'
import type { Ingredient } from '../src/types'

afterEach(() => ingredientById.clear())
const recipe = (nameKo: string, ...names: string[]) => {
  names.forEach(name => ingredientById.set(name, { id: name, name, nameKo: name } as Ingredient))
  return { nameKo, items: names.map(name => ({ ingredientId: name, defaultAmount: 1, defaultUnit: 'g' as const })) }
}

it('classifies dishes by their main meat or seafood', () => {
  expect(recipeHasProtein(recipe('제육', '돼지 목살'), '돼지고기')).toBe(true)
  expect(recipeHasProtein(recipe('불고기', '소고기 앞다리살'), '소고기')).toBe(true)
  expect(recipeHasProtein(recipe('불고기', '소고기 앞다리살'), '돼지고기')).toBe(false)
  expect(recipeHasProtein(recipe('피자', '닭가슴살 (생닭)'), '닭고기')).toBe(true)
  expect(recipeHasProtein(recipe('감바스', '새우 (대)'), '해산물')).toBe(true)
  expect(recipeHasProtein(recipe('멸치볶음'), '해산물')).toBe(true)
})

it('ignores stocks and fish seasonings', () => {
  const soup = recipe('된장찌개', '조미료 (다시다)', '치킨스톡', '소고기 육수', '멸치액젓', '새우젓', '참치액', '멸치')
  for (const protein of ['소고기', '돼지고기', '닭고기', '해산물'] as const) expect(recipeHasProtein(soup, protein)).toBe(false)
})
