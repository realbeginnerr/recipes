import { expect, it } from 'vitest'
import { defaultRecipeAmount } from '../src/utils/recipeDefaults'

const base = { baseAmount: 1, baseUnit: '개', conversions: { 개: 140, g: 1 }, allowedUnits: ['g', '개'] }

it('starts a recipe row with the ingredient base amount and unit', () => {
  expect(defaultRecipeAmount(base)).toEqual({ amount: 1, unit: '개' })
  expect(defaultRecipeAmount({ ...base, baseAmount: 15, baseUnit: 'g' })).toEqual({ amount: 15, unit: 'g' })
})

it('falls back to 100 of the first allowed unit when the base unit cannot be used', () => {
  expect(defaultRecipeAmount({ ...base, baseUnit: '캔' })).toEqual({ amount: 100, unit: 'g' })
  expect(defaultRecipeAmount({ ...base, baseAmount: 0 })).toEqual({ amount: 100, unit: 'g' })
  expect(defaultRecipeAmount({ ...base, conversions: { g: 1 } })).toEqual({ amount: 100, unit: 'g' })
})
