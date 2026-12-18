import { beforeEach, expect, it, vi } from 'vitest'
import { deleteDoc } from 'firebase/firestore'
import { deleteIngredientFromFirestore } from '../src/services/ingredientService'
import { loadRecipesFromFirestore } from '../src/services/recipeService'
import { ingredientInUseMessage } from '../src/utils/ingredientUsage'

vi.mock('../src/firebase', () => ({ db: {} }))
vi.mock('firebase/firestore', () => ({ collection: vi.fn(), addDoc: vi.fn(), getDocs: vi.fn(), setDoc: vi.fn(), deleteDoc: vi.fn(), doc: vi.fn() }))
vi.mock('../src/data/recipe', () => ({ recipes: [] }))
vi.mock('../src/services/recipeService', () => ({ loadRecipesFromFirestore: vi.fn(), mergeStaticAndFirestoreRecipes: (_static: unknown, docs: unknown) => docs }))

const item = (ingredientId: string) => ({ ingredientId, defaultAmount: 1, defaultUnit: 'g' })
beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(loadRecipesFromFirestore).mockResolvedValue([
    { id: 'a', name: 'Anchovy', nameKo: '멸치볶음', items: [item('paste')] },
    { id: 'b', name: 'Noodles', nameKo: '쫄면', items: [], sideItems: [item('egg')] },
  ] as never)
})

it('does not delete an ingredient a recipe uses, in main or side items, and names the recipe', async () => {
  for (const [id, name] of [['paste', '멸치볶음'], ['egg', '쫄면']]) {
    const error = await deleteIngredientFromFirestore(id).then(() => undefined, reason => reason)
    expect(ingredientInUseMessage(error, true)).toContain(name)
  }
  expect(deleteDoc).not.toHaveBeenCalled()
})

it('deletes an ingredient no recipe uses', async () => {
  await deleteIngredientFromFirestore('unused')
  expect(deleteDoc).toHaveBeenCalledTimes(1)
})
