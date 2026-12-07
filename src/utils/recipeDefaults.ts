import type { Ingredient } from '../types'

/**
 * Amount and unit a recipe row starts with when an ingredient is added.
 * It is the ingredient's own base amount (e.g. 1 개 of multigrain rice); an ingredient whose
 * base unit cannot be used falls back to 100 of its first allowed unit.
 */
export function defaultRecipeAmount(ingredient: Pick<Ingredient, 'baseAmount' | 'baseUnit' | 'conversions' | 'allowedUnits'>): { amount: number; unit: string } {
  const factor = ingredient.conversions[ingredient.baseUnit]
  const usable = Number.isFinite(ingredient.baseAmount) && ingredient.baseAmount > 0
    && ingredient.allowedUnits.includes(ingredient.baseUnit) && Number.isFinite(factor) && factor > 0
  return usable ? { amount: ingredient.baseAmount, unit: ingredient.baseUnit } : { amount: 100, unit: ingredient.allowedUnits[0] }
}
