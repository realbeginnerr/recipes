import { useEffect, useState } from 'react'
import { useAdmin } from '../context/AdminContext'
import { recipes as staticRecipes } from '../data/recipe'
import { loadIngredientsFromFirestore } from '../services/ingredientService'
import { loadRecipesFromFirestore, mergeStaticAndFirestoreRecipes } from '../services/recipeService'
import type { Recipe } from '../types'

export function useRecipe(id: string | undefined) {
  const { isAdmin } = useAdmin()
  const [recipes, setRecipes] = useState<Recipe[]>(staticRecipes)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true); setError(false)
    async function load() {
      try {
        if (import.meta.env.DEV && id === '__shoppable-demo__') {
          const { demoRecipe } = await import('../dev/shoppableDemo')
          if (!cancelled) setRecipes([demoRecipe])
          return
        }
        await loadIngredientsFromFirestore()
        const docs = await loadRecipesFromFirestore()
        if (!cancelled) setRecipes(mergeStaticAndFirestoreRecipes(staticRecipes, docs))
      } catch { if (!cancelled) setError(true) }
      finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [attempt, id])
  const recipe = recipes.find(value => value.id === id && (isAdmin || !value.hidden))
  return { recipe, loading, error, retry: () => setAttempt(value => value + 1) }
}
