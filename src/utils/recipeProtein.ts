import { ingredientById } from '../data/ingredientCache'
import type { Recipe } from '../types'

export const proteinFilters = ['소고기', '돼지고기', '닭고기', '해산물'] as const
export type ProteinFilter = typeof proteinFilters[number]
export const proteinEnglish: Record<ProteinFilter, string> = { 소고기: 'Beef', 돼지고기: 'Pork', 닭고기: 'Chicken', 해산물: 'Seafood' }

export const isProteinFilter = (value: string): value is ProteinFilter => (proteinFilters as readonly string[]).includes(value)

const ingredientPatterns: Record<ProteinFilter, RegExp> = {
  소고기: /소고기|쇠고기|한우|우삼겹|차돌/,
  돼지고기: /돼지|목살|삼겹|스팸|베이컨|소시지|순대|햄$/,
  닭고기: /^닭/,
  해산물: /새우|오징어|쭈꾸미|주꾸미|낙지|문어|게살|크래미|맛살|어묵|조개|바지락|홍합|전복|관자|고등어|갈치|연어|참치|황태|북어|명태|꽁치|장어|명란/,
}
// Stocks, sauces and salted or fermented seasonings do not make a dish a meat or seafood dish.
const seasoning = /다시|육수|스톡|소스|액|젓/
// Anchovies are usually broth, so they count only when the dish is named after them.
const namePatterns: Record<ProteinFilter, RegExp> = {
  소고기: /소고기|쇠고기|소불고기/,
  돼지고기: /돼지|제육|돈까스|돈가스|수육|삼겹|스팸/,
  닭고기: /닭|치킨/,
  해산물: /새우|오징어|쭈꾸미|주꾸미|게살|어묵|고등어|참치|멸치|감바스|해물/,
}

export function recipeHasProtein(recipe: Pick<Recipe, 'nameKo' | 'items'>, protein: ProteinFilter): boolean {
  // A sauce named after a dish (돈까스 소스) is judged by its ingredients only.
  return (!recipe.nameKo.includes('소스') && namePatterns[protein].test(recipe.nameKo)) ||(recipe.items ?? []).some(item => {
    const name = ingredientById.get(item.ingredientId)?.nameKo ?? ''
    return ingredientPatterns[protein].test(name) && !seasoning.test(name)
  })
}
