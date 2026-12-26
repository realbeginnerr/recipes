import type { RecipeImage, RecipeProductTag } from '../types/shoppable'
import { reconcileRecipeGallery } from '../utils/recipeGallery'
import { recipeCookingDates, recipeCookingHistory } from '../utils/recipeCookingDates'
import {
  collection,
  doc,
  getDocs,
  getDocsFromServer,
  runTransaction,
  orderBy,
  query,
} from 'firebase/firestore'
import { db } from '../firebase'
import { cachedList, expireReadCache } from './readCache'
import { assertRecipeUnits } from '../utils/recipeUnitValidation'
import { canonicalIngredientId } from '../data/ingredientCatalogOverrides'
import type { Recipe } from '../types'
import { getRecipeCategories, type RecipeCategory } from '../utils/recipeCategory'
import type { TeaTag } from '../utils/teaCategory'
import { recipes as staticRecipes } from '../data/recipe'
import { ingredientById } from '../data/ingredientCache'
import { assertNoRecipeIngredientCycle } from '../utils/recipeAsIngredient'
import { assertUniqueRecipeNames } from '../utils/recipeNameValidation'

export type FirestoreRecipeItem = {
  cookingGroup?: string
  ingredientId: string
  amount: number
  unit: string
}

export type FirestoreRecipe = {
  finishedWeightGrams?: number
  revision?: number
  catalog?: 'tea'
  sourceRecipeId?: string
  teaTags?: TeaTag[]
  categories?: RecipeCategory[]
  deleted?: boolean
  id?: string
  name: string
  nameKo: string
  imageUrl: string
  imageUrls?: string[]
  images?: RecipeImage[]
  productTags?: RecipeProductTag[]
  photoProductDescription?: string
  photoProductUrl?: string
  link?: string
  memo: string
  cookingGroupOrder?: string[]
  cookingContent?: string
  cookingSteps?: import('../utils/cookingSteps').CookingStep[]
  platingBlocks?: { id: string; type: 'text' | 'image'; value: string }[]
  mealContent?: string
  mealImages?: string[]
  tasteRating: number
  divisionCount?: number
  cookingTimeMinutes?: number
  lastCookedAt?: string
  cookedDates?: string[]
  createdAt: number
  items: FirestoreRecipeItem[]
  sideItems?: FirestoreRecipeItem[]
  hidden?: boolean
}

const COLLECTION = 'recipes'
const expireRecipes = () => expireReadCache(COLLECTION)

// No createdAt: this deleted metadata document is excluded from the ordered
// recipe list. Reading/writing it serializes name scans across concurrent saves
// without requiring a new collection or a production security-rule change.
// Firestore reserves document IDs matching __.*__; use an ordinary ID.
const NAME_GUARD = 'recipe-name-guard'
async function writeRecipeWithUniqueNames(id: string, data: Record<string, unknown> & { name: string; nameKo: string }, expectedRevision?: number, requireExisting = false) {
  if (data.finishedWeightGrams !== undefined && (typeof data.finishedWeightGrams !== 'number' || !Number.isFinite(data.finishedWeightGrams) || data.finishedWeightGrams <= 0)) throw new Error('완성 중량은 0보다 커야 합니다.')
  await runTransaction(db, async transaction => {
    const guardRef = doc(db, COLLECTION, NAME_GUARD)
    const guard = await transaction.get(guardRef)
    if (expectedRevision !== undefined) {
      const current = (await transaction.get(doc(db, COLLECTION, id))).data()
      if (current?.deleted || (!current && requireExisting)) {
        throw Object.assign(new Error('This recipe was deleted.'), { code: 'recipe/deleted' })
      }
      if ((current?.revision ?? 0) !== expectedRevision) {
        throw Object.assign(new Error('This recipe changed in another session.'), { code: 'recipe/conflict' })
      }
    }
    // Use the server, never an offline cache, for the duplicate check. All app
    // recipe writes update the guard so a concurrent commit retries this scan.
    const snapshot = await getDocsFromServer(collection(db, COLLECTION))
    const stored = snapshot.docs.filter(item => item.id !== NAME_GUARD).map(item => ({ ...item.data(), id: item.id } as FirestoreRecipe))
    assertUniqueRecipeNames({ id, name: data.name, nameKo: data.nameKo }, [
      ...staticRecipes.filter(item => !stored.some(saved => saved.id === item.id || (saved.name === item.name && saved.nameKo === item.nameKo))), ...stored,
    ])
    if ([...ingredientById.values()].some(ingredient => ingredient.sourceRecipeId)) {
      const graph = new Map(mergeStaticAndFirestoreRecipes(staticRecipes, stored).map(recipe => [recipe.id, recipe]))
      graph.set(id, convertToRecipe({ ...data, id } as FirestoreRecipe))
      assertNoRecipeIngredientCycle(id, graph, ingredientById)
    }
    transaction.set(guardRef, { deleted: true, items: [], revision: (guard.data()?.revision ?? 0) + 1 })
    transaction.set(doc(db, COLLECTION, id), data)
  }).finally(expireRecipes)
}

export async function saveRecipeToFirestore(
  recipe: Omit<FirestoreRecipe, 'id' | 'createdAt'>
): Promise<string> {
  if ([...recipe.items, ...(recipe.sideItems ?? [])].some(item => !Number.isFinite(item.amount) || item.amount < 0)) {
    throw Object.assign(new Error('Invalid ingredient quantity.'), { code: 'recipe/invalid-amount' })
  }
  assertRecipeUnits([...recipe.items, ...(recipe.sideItems ?? [])])
  const docRef = doc(collection(db, COLLECTION))
  const data = {
    ...recipe,
    revision: 1,
    ...reconcileRecipeGallery({ ...recipe, id: '' }),
    items: recipe.items.map(item => ({ ...item, ingredientId: canonicalIngredientId(item.ingredientId) })),
    ...(recipe.sideItems ? { sideItems: recipe.sideItems.map(item => ({ ...item, ingredientId: canonicalIngredientId(item.ingredientId) })) } : {}),
    categories: getRecipeCategories(recipe),
    createdAt: Date.now(),
  }
  for (const key of Object.keys(data)) {
    if ((data as Record<string, unknown>)[key] === undefined) delete (data as Record<string, unknown>)[key]
  }
  await writeRecipeWithUniqueNames(docRef.id, data)
  return docRef.id
}

export async function updateRecipeInFirestore(recipe: Recipe): Promise<void> {
  if ([...recipe.items, ...(recipe.sideItems ?? [])].some(item => !Number.isFinite(item.defaultAmount) || item.defaultAmount < 0)) {
    throw Object.assign(new Error('수량을 확인해 주세요. 계산할 수 없는 값은 저장할 수 없습니다.'), { code: 'recipe/invalid-amount' })
  }
  const { id, items, sideItems, ...rest } = recipe
  assertRecipeUnits([...items, ...(sideItems ?? [])].map(item => ({ ingredientId: item.ingredientId, unit: item.defaultUnit })))
  const data: Record<string, unknown> = {
    ...rest,
    revision: (recipe.revision ?? 0) + 1,
    ...recipeCookingHistory(recipe),
    ...reconcileRecipeGallery(recipe),
    categories: getRecipeCategories(recipe),
    items: items.map((item) => ({
      ingredientId: canonicalIngredientId(item.ingredientId),
      amount: item.defaultAmount,
      unit: item.defaultUnit,
      ...(item.cookingGroup?.trim() ? { cookingGroup: item.cookingGroup.trim() } : {}),
    })),
    sideItems: (sideItems ?? []).map((item) => ({
      ingredientId: canonicalIngredientId(item.ingredientId),
      amount: item.defaultAmount,
      unit: item.defaultUnit,
      ...(item.cookingGroup?.trim() ? { cookingGroup: item.cookingGroup.trim() } : {}),
    })),
  }
  for (const key of Object.keys(data)) {
    if (data[key] === undefined) delete data[key]
  }
  await writeRecipeWithUniqueNames(id, { ...data, name: recipe.name.trim(), nameKo: recipe.nameKo.trim() }, recipe.revision ?? 0, recipe.revision !== undefined)
}

// Changes only the cooking dates (used by the calendar drag). Unlike a full save it does not need the
// ingredient catalog, and the name scan is skipped because no name changes.
export async function updateRecipeCookingDatesInFirestore(id: string, cookedDates: string[], expectedRevision: number): Promise<void> {
  const history = recipeCookingHistory({ cookedDates })
  await runTransaction(db, async transaction => {
    const recipeRef = doc(db, COLLECTION, id)
    const current = (await transaction.get(recipeRef)).data()
    if (!current || current.deleted) throw Object.assign(new Error('This recipe was deleted.'), { code: 'recipe/deleted' })
    if ((current.revision ?? 0) !== expectedRevision) throw Object.assign(new Error('This recipe changed in another session.'), { code: 'recipe/conflict' })
    transaction.update(recipeRef, { ...history, revision: expectedRevision + 1 })
  }).finally(expireRecipes)
}

// Adds (cooked) or removes one cooking date on several recipes at once (calendar registration and its undo).
// It works on the stored dates, so no revision check is needed. Returns only the recipes it changed.
export async function setRecipesCookingDateInFirestore(ids: string[], date: string, cooked: boolean): Promise<{ id: string; cookedDates: string[]; revision: number }[]> {
  return runTransaction(db, async transaction => {
    const refs = ids.map(id => doc(db, COLLECTION, id))
    const snapshots = await Promise.all(refs.map(ref => transaction.get(ref)))
    const changed: { id: string; cookedDates: string[]; revision: number }[] = []
    snapshots.forEach((snapshot, index) => {
      const current = snapshot.data()
      if (!current || current.deleted) throw Object.assign(new Error('This recipe was deleted.'), { code: 'recipe/deleted' })
      const dates = recipeCookingDates(current)
      if (dates.includes(date) === cooked) return
      const history = recipeCookingHistory({ cookedDates: cooked ? [...dates, date] : dates.filter(value => value !== date) })
      const revision = (current.revision ?? 0) + 1
      // Firestore rejects undefined, which is the last date of an emptied history.
      transaction.update(refs[index], { cookedDates: history.cookedDates, lastCookedAt: history.lastCookedAt ?? '', revision })
      changed.push({ id: ids[index], cookedDates: history.cookedDates, revision })
    })
    return changed
  }).finally(expireRecipes)
}

export async function deleteRecipeFromFirestore(id: string, expectedRevision?: number): Promise<void> {
  await runTransaction(db, async transaction => {
    const guardRef = doc(db, COLLECTION, NAME_GUARD)
    const guard = await transaction.get(guardRef)
    const current = (await transaction.get(doc(db, COLLECTION, id))).data()
    if (expectedRevision !== undefined && !current) {
      throw Object.assign(new Error('This recipe was deleted.'), { code: 'recipe/deleted' })
    }
    if (expectedRevision !== undefined && (current?.revision ?? 0) !== expectedRevision) {
      throw Object.assign(new Error('This recipe changed in another session.'), { code: 'recipe/conflict' })
    }
    transaction.set(guardRef, { deleted: true, items: [], revision: (guard.data()?.revision ?? 0) + 1 })
    transaction.set(doc(db, COLLECTION, id), { deleted: true, revision: (current?.revision ?? 0) + 1 }, { merge: true })
  }).finally(expireRecipes)
}

export async function loadRecipesFromFirestore({ fresh = false } = {}): Promise<FirestoreRecipe[]> {
  const stored = await cachedList<FirestoreRecipe>(COLLECTION, async () => {
    const snapshot = await getDocs(query(collection(db, COLLECTION), orderBy('createdAt', 'asc')))
    return {
      data: snapshot.docs.map(doc => ({ id: doc.id, ...(doc.data() as Omit<FirestoreRecipe, 'id'>) })),
      offline: snapshot.metadata?.fromCache === true,
    }
  }, fresh)
  return stored.map(recipe => ({
    ...recipe,
    ...reconcileRecipeGallery({ ...recipe, id: '' }),
    items: recipe.items.map(item => ({ ...item, ingredientId: canonicalIngredientId(item.ingredientId) })),
    sideItems: recipe.sideItems?.map(item => ({ ...item, ingredientId: canonicalIngredientId(item.ingredientId) })),
  }))
}

export function convertToRecipe(fs: FirestoreRecipe): Recipe {
  return {
    revision: fs.revision ?? 0,
    id: fs.id ?? '',
    catalog: fs.catalog,
    sourceRecipeId: fs.sourceRecipeId,
    teaTags: fs.teaTags,
    categories: getRecipeCategories(fs),
    name: fs.name,
    nameKo: fs.nameKo || fs.name,
    imageUrl: fs.imageUrl || '',
    imageUrls: fs.imageUrls,
    ...reconcileRecipeGallery({ ...fs, id: fs.id ?? '' }),
    memo: fs.memo,
    photoProductDescription: fs.photoProductDescription,
    photoProductUrl: fs.photoProductUrl,
    cookingGroupOrder: fs.cookingGroupOrder,
    cookingContent: fs.cookingContent,
    cookingSteps: fs.cookingSteps,
    platingBlocks: fs.platingBlocks,
    mealContent: fs.mealContent,
    mealImages: fs.mealImages,
    tasteRating: fs.tasteRating,
    divisionCount: fs.divisionCount,
    cookingTimeMinutes: fs.cookingTimeMinutes,
    finishedWeightGrams: fs.finishedWeightGrams,
    ...recipeCookingHistory(fs),
    createdAt: fs.createdAt,
    link: fs.link,
    hidden: fs.hidden,
    items: fs.items.map((item) => ({
      ingredientId: canonicalIngredientId(item.ingredientId),
      defaultAmount: item.amount,
      defaultUnit: item.unit,
      ...(item.cookingGroup ? { cookingGroup: item.cookingGroup } : {}),
    })),
    sideItems: fs.sideItems?.map((item) => ({
      ingredientId: canonicalIngredientId(item.ingredientId),
      defaultAmount: item.amount,
      defaultUnit: item.unit,
      ...(item.cookingGroup ? { cookingGroup: item.cookingGroup } : {}),
    })),
  }
}

export function mergeStaticAndFirestoreRecipes(
  staticRecipes: Recipe[],
  firestoreRecipes: FirestoreRecipe[],
): Recipe[] {
  const merged = [...staticRecipes]
  for (const firestoreRecipe of firestoreRecipes) {
    const duplicateIndex = merged.findIndex((existing) =>
      existing.id === firestoreRecipe.id || (
        existing.catalog === firestoreRecipe.catalog &&
        existing.name.toLocaleLowerCase() === firestoreRecipe.name.toLocaleLowerCase() &&
        existing.nameKo.toLocaleLowerCase() === firestoreRecipe.nameKo.toLocaleLowerCase()
      ),
    )
    if (firestoreRecipe.deleted) {
      if (duplicateIndex !== -1) merged.splice(duplicateIndex, 1)
      continue
    }
    const recipe = convertToRecipe(firestoreRecipe)
    if (duplicateIndex === -1) merged.push(recipe)
    else merged[duplicateIndex] = recipe
  }
  return merged
}
