import type { RecipeItem, RecipeRowState } from '../types'
import { INGREDIENT_UNITS } from '../constants/ingredientUnits'

// Rows are read unit by unit (no gram conversion): these units come first, any other unit follows.
const unitOrder = ['g', 'ml', 'T', 't', '개', '줌', '꼬집', '컵', '캔', '팩', 'oz', 'lbs']

function unitRank(unit: string) {
  const name = INGREDIENT_UNITS.find(value => value.ko === unit || value.en === unit)?.ko ?? unit
  const rank = unitOrder.indexOf(name)
  return rank === -1 ? unitOrder.length : rank
}

export function cookingGroupOrder(items: { cookingGroup?: string }[], preferred: string[] = []) {
  const names = [...new Set(items.map(item => item.cookingGroup?.trim() ?? ''))]
  const existing = new Set(names)
  return [...new Set([...preferred.map(name => name.trim()).filter(name => existing.has(name)), ...names])]
}

export function recipeCookingGroups(rows: RecipeRowState[], items: RecipeItem[], preferred: string[] = []) {
  const groups = new Map<string, { row: RecipeRowState; index: number }[]>()
  rows.forEach((row, index) => {
    const name = items[index]?.cookingGroup?.trim() ?? ''
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push({ row, index })
  })
  return cookingGroupOrder(Array.from(groups.keys(), cookingGroup => ({ cookingGroup })), preferred)
    .map(name => ({ name, entries: groups.get(name)!.sort((a, b) => unitRank(a.row.unit) - unitRank(b.row.unit) || b.row.amount - a.row.amount || a.index - b.index) }))
}
