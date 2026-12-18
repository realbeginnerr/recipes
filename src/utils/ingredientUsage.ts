// An ingredient that a recipe still uses cannot be deleted: the recipe would keep an unknown id and could no longer be saved.
export type IngredientUsage = { nameKo: string; name: string }

export function ingredientInUseError(recipes: IngredientUsage[]) {
  return Object.assign(new Error('This ingredient is used by recipes.'), { code: 'ingredient/in-use' as const, recipes })
}

// Returns the message to show, or undefined when the error is something else.
export function ingredientInUseMessage(error: unknown, ko: boolean): string | undefined {
  if (!error || typeof error !== 'object' || !('code' in error) || error.code !== 'ingredient/in-use' || !('recipes' in error)) return undefined
  const names = (error.recipes as IngredientUsage[]).map(recipe => ko ? recipe.nameKo || recipe.name : recipe.name || recipe.nameKo).join(', ')
  return ko
    ? `사용 중인 식재료라 삭제할 수 없어요. 먼저 이 레시피에서 빼거나 다른 식재료로 바꿔 주세요: ${names}`
    : `This ingredient is in use and cannot be deleted. First remove or replace it in: ${names}`
}
