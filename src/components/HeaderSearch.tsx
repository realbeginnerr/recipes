import { useEffect, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Input } from './ui/input'
import { useLanguage } from '../context/LanguageContext'
import { useAdmin } from '../context/AdminContext'
import { ingredients as ingredientCache } from '../data/ingredientCache'
import { recipes as staticRecipes } from '../data/recipe'
import { loadIngredientsFromFirestore } from '../services/ingredientService'
import { loadRecipesFromFirestore, mergeStaticAndFirestoreRecipes } from '../services/recipeService'
import type { Recipe } from '../types'
import { getIngredientDisplayName, getRecipeDisplayName } from '../utils/displayNames'
import { ingredientMatchesSearch, recipeMatchesSearch } from '../utils/search'
import { getRecipeCategories } from '../utils/recipeCategory'

const PREVIEW = 6

// One search box for the whole site: recipes (names, ingredients, memo, steps) and ingredients.
export function HeaderSearch() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const { language } = useLanguage()
  const { isAdmin } = useAdmin()
  const ko = language === 'ko'
  const onList = pathname === '/recipes' || pathname === '/ingredients'
  const applied = onList ? new URLSearchParams(search).get('q') ?? '' : ''
  const [draft, setDraft] = useState(applied)
  const [open, setOpen] = useState(false)
  const [data, setData] = useState<{ path: string; recipes: Recipe[] } | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => { setDraft(applied); setOpen(false) }, [pathname, applied])

  // Read only once the box is used, and again after moving to another page so edits show up.
  useEffect(() => {
    if (!open || data?.path === pathname) return
    let cancelled = false
    setFailed(false)
    void (async () => {
      try {
        await loadIngredientsFromFirestore()
        const docs = await loadRecipesFromFirestore()
        if (!cancelled) setData({ path: pathname, recipes: mergeStaticAndFirestoreRecipes(staticRecipes, docs) })
      } catch { if (!cancelled) setFailed(true) }
    })()
    return () => { cancelled = true }
  }, [open, pathname, data?.path])

  const query = draft.trim()
  const recipes = !query || !data ? [] : data.recipes
    .filter(recipe => (isAdmin || !recipe.hidden) && recipe.catalog !== 'tea' && !getRecipeCategories(recipe).includes('차'))
    .filter(recipe => recipeMatchesSearch(recipe, query))
    // Name matches first: a dish asked for by name should not sit below dishes that only use it.
    .sort((a, b) => Number(nameMatches(b, query)) - Number(nameMatches(a, query)) || getRecipeDisplayName(a, language).localeCompare(getRecipeDisplayName(b, language), language))
  const ingredients = !query || !data ? [] : ingredientCache
    .filter(ingredient => ingredientMatchesSearch(ingredient, query))
    .sort((a, b) => getIngredientDisplayName(a, language).localeCompare(getIngredientDisplayName(b, language), language))

  const listUrl = (page: '/recipes' | '/ingredients', value: string) => `${page}?q=${encodeURIComponent(value)}`

  function change(value: string) {
    setDraft(value)
    setOpen(true)
    // Emptying the box also lifts the filter on the list being shown.
    if (!value && applied) navigate(pathname === '/recipes' ? '/recipes?view=list' : pathname, { replace: true })
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!query) return
    const ingredientsOnly = data !== null && recipes.length === 0 && ingredients.length > 0
    const page = ingredientsOnly || (pathname === '/ingredients' && (data === null || ingredients.length > 0)) ? '/ingredients' : '/recipes'
    setOpen(false)
    navigate(listUrl(page, query))
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape' && open) { event.stopPropagation(); setOpen(false) }
    // Enter that only finishes a Korean syllable must not search yet.
    if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault()
  }

  return <form role="search" className="header-search" onSubmit={submit} onKeyDown={onKeyDown}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false) }}>
    <span className="header-search__icon" aria-hidden="true">⌕</span>
    <Input density="compact" type="search" enterKeyHint="search" aria-label={ko ? '통합 검색' : 'Search everything'} placeholder={ko ? '검색어 입력' : 'Search'}
      value={draft} onChange={event => change(event.target.value)} onFocus={() => setOpen(true)} />
    {open && query && <div className="header-search__panel">
      {failed ? <p role="alert">{ko ? '검색할 내용을 불러오지 못했습니다.' : 'Unable to load search results.'}</p>
        : !data ? <p role="status">{ko ? '찾는 중…' : 'Searching…'}</p>
        : !recipes.length && !ingredients.length ? <p role="status">{ko ? '검색 결과가 없어요' : 'No results'}</p>
        : <>
          {recipes.length > 0 && <section aria-label={ko ? '레시피 검색 결과' : 'Recipe results'}>
            <h2>{ko ? `레시피 ${recipes.length}개` : `Recipes (${recipes.length})`}</h2>
            <ul>{recipes.slice(0, PREVIEW).map(recipe => <li key={recipe.id}><Link to={`/recipe/${recipe.id}`} onClick={() => setOpen(false)}>{getRecipeDisplayName(recipe, language)}</Link></li>)}</ul>
            {recipes.length > PREVIEW && <Link className="header-search__all" to={listUrl('/recipes', query)} onClick={() => setOpen(false)}>{ko ? '레시피 모두 보기' : 'See all recipes'}</Link>}
          </section>}
          {ingredients.length > 0 && <section aria-label={ko ? '식재료 검색 결과' : 'Ingredient results'}>
            <h2>{ko ? `식재료 ${ingredients.length}개` : `Ingredients (${ingredients.length})`}</h2>
            <ul>{ingredients.slice(0, PREVIEW).map(ingredient => <li key={ingredient.id}><Link to={listUrl('/ingredients', getIngredientDisplayName(ingredient, language))} onClick={() => setOpen(false)}>{getIngredientDisplayName(ingredient, language)}</Link></li>)}</ul>
            {ingredients.length > PREVIEW && <Link className="header-search__all" to={listUrl('/ingredients', query)} onClick={() => setOpen(false)}>{ko ? '식재료 모두 보기' : 'See all ingredients'}</Link>}
          </section>}
        </>}
    </div>}
  </form>
}

function nameMatches(recipe: Recipe, query: string) {
  const normalized = query.toLowerCase()
  return [recipe.nameKo, recipe.name].some(name => name.toLowerCase().includes(normalized))
}
