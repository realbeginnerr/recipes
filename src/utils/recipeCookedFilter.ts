import type { Recipe } from '../types'
import { recipeCookingDates } from './recipeCookingDates'

export const cookedFilters = ['요리 해봤던 것', '아직 요리 전'] as const
export type CookedFilter = typeof cookedFilters[number]
export const cookedEnglish: Record<CookedFilter, string> = { '요리 해봤던 것': 'Cooked before', '아직 요리 전': 'Not cooked yet' }

export const isCookedFilter = (value: string): value is CookedFilter => (cookedFilters as readonly string[]).includes(value)

// A recipe counts as cooked when it has at least one cooking date.
export const recipeMatchesCookedFilter = (recipe: Pick<Recipe, 'cookedDates' | 'lastCookedAt'>, filter: CookedFilter) =>
  (recipeCookingDates(recipe).length > 0) === (filter === '요리 해봤던 것')
