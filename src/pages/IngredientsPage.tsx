import { useSearchParams } from 'react-router-dom'
import { getIngredientDisplayName } from '../utils/displayNames'
import { ContentState } from '../components/feedback/ContentState'
import { RegistrationActions } from '../components/catalog/RegistrationRequestButton'
import { useAddPageAccess } from '../components/AddPageAccessProvider'
import { useAdmin } from '../context/AdminContext'
import { IngredientCard } from '../components/ingredient/IngredientCard'
import { IngredientsPage as IngredientTable } from './IngredientManagementPage'
import { ContentSwitcher, Switch } from '@carbon/react'
import { LayoutGrid, List } from 'lucide-react'
import { PageIntro } from '../components/catalog/CatalogControls'
import { ScrollTopButton } from '../components/ScrollTopButton'
import { RecipeFilterButton, SelectedFilterChips, type FilterGroup } from '../components/RecipeFilter'
import { Button } from '@/components/ui/button'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLanguage } from '../context/LanguageContext'
import { ingredients as ingredientCache } from '../data/ingredientCache'
import { recipes as staticRecipes } from '../data/recipe'
import { ingredientPresentation } from '../data/ingredientPresentation'
import { deleteIngredientFromFirestore, ingredientByName, loadIngredientsFromFirestore } from '../services/ingredientService'
import { ingredientInUseMessage } from '../utils/ingredientUsage'
import { loadRecipesFromFirestore, mergeStaticAndFirestoreRecipes } from '../services/recipeService'
import type { Ingredient, Recipe } from '../types'
import './RecipePage.css'
import './IngredientsPage.css'
import './IngredientViewSwitcher.scss'
import { ingredientFeatures } from '../constants/ingredientFeatures'
import { recipeContainsIngredient } from '../utils/recipeIngredients'
import { ingredientCategory } from '../utils/ingredientCategory'
import { loadFavoriteIngredientIds } from '../utils/ingredientFavorites'

const categories = ['전체', '탄수화물', '단백질', '지방', '채소', '과일', '음료', '기타']
const storageLocations = ['냉장실', '냉동실', '실온보관']
const filterOptions = ['전체', '즐겨찾기', ...categories.slice(1).filter(value => value !== '기타' && value !== '음료'), ...storageLocations, '음료', '기타']
const english: Record<string, string> = { 전체: 'All', 즐겨찾기: 'Favorites', 탄수화물: 'Carbs', 단백질: 'Protein', 지방: 'Fats', 채소: 'Vegetables', 과일: 'Fruit', 음료: 'Drinks', 기타: 'Other', '냉장실': 'Fridge', '냉동실': 'Freezer', '실온보관': 'Room temperature' }
function presentation(ingredient: Ingredient) {
  const name = ingredient.nameKo ?? ingredient.name
  const stored = ingredientByName.get(name) ?? ingredientByName.get(ingredient.name.toLowerCase())
  const reference = ingredientPresentation[name] ?? Object.entries(ingredientPresentation).find(([key]) => name.includes(key))?.[1]
  const category = ingredientCategory(ingredient, stored?.category, reference?.category)
  const hasImageOverride = stored && Object.prototype.hasOwnProperty.call(stored, 'imageUrl')
  const image = hasImageOverride ? stored.imageUrl || undefined : reference?.image
  return { category, image, storageLocation: stored?.storageLocation, createdAt: stored?.createdAt ?? 0 }
}

export function IngredientsPage() {
  const { isAdmin } = useAdmin()
  const { requestAccess } = useAddPageAccess()
  const { language } = useLanguage()
  const ko = language === 'ko'
  const [ingredients, setIngredients] = useState<Ingredient[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>(staticRecipes)
  const deletingIds = useRef(new Set<string>())
  const [deleting, setDeleting] = useState<Set<string>>(new Set())
  const [deleteError, setDeleteError] = useState('')
  async function deleteIngredient(id: string) {
    if (!isAdmin || deletingIds.current.has(id)) return
    const ingredient = ingredients.find(item => item.id === id)
    if (!ingredient) return
    const name = getIngredientDisplayName(ingredient, language)
    if (!window.confirm(ko ? `'${name}' 식재료를 정말 삭제할까요?` : `Are you sure you want to delete '${name}'?`)) return
    deletingIds.current.add(id)
    setDeleting(new Set(deletingIds.current))
    setDeleteError('')
    try {
      await deleteIngredientFromFirestore(id)
      setIngredients(current => current.filter(ingredient => ingredient.id !== id))
    } catch (error) {
      setDeleteError(ingredientInUseMessage(error, ko) ?? (ko ? '식재료를 삭제하지 못했습니다. 다시 시도해주세요.' : 'Unable to delete the ingredient. Please try again.'))
    } finally {
      deletingIds.current.delete(id)
      setDeleting(new Set(deletingIds.current))
    }
  }
  // The search box lives in the site header; this list follows its ?q= value.
  const [searchParams] = useSearchParams()
  const query = searchParams.get('q') ?? ''
  const [category, setCategory] = useState<string[]>([])
  const [favorites, setFavorites] = useState(loadFavoriteIngredientIds)
  useEffect(() => {
    const refresh = () => setFavorites(loadFavoriteIngredientIds())
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  const [view, setView] = useState<'grid' | 'list'>('list')
  function changeView(next: 'grid' | 'list') {
    setView(next)
  }
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(false)
    async function load() {
      try {
        await loadIngredientsFromFirestore()
        if (!cancelled) {
          setIngredients([...ingredientCache])
          setFavorites(loadFavoriteIngredientIds())
        }
        const docs = await loadRecipesFromFirestore()
        if (!cancelled) setRecipes(mergeStaticAndFirestoreRecipes(staticRecipes, docs))
      } catch { if (!cancelled) setError(true) }
      finally { if (!cancelled) setLoading(false) }
    }
    void load()
    return () => { cancelled = true }
  }, [attempt])
  const visible = useMemo(() => ingredients.filter(ingredient => {
    const match = `${getIngredientDisplayName(ingredient, language)} ${ingredient.name} ${ingredient.nameKo ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())
    const selectedCategories = category.filter(value => value !== '즐겨찾기' && !storageLocations.includes(value))
    const selectedStorage = category.filter(value => storageLocations.includes(value))
    const details = presentation(ingredient)
    return match && (!category.includes('즐겨찾기') || favorites.has(ingredient.id))
      && (selectedCategories.length === 0 || selectedCategories.includes(details.category))
      && (selectedStorage.length === 0 || selectedStorage.includes(details.storageLocation ?? ''))
  }).sort((a, b) => {
    return getIngredientDisplayName(a, language).localeCompare(getIngredientDisplayName(b, language), language)
  }), [ingredients, query, category, favorites, ko, language])

  const option = (value: string) => ({ value, label: ko ? value : english[value] })
  const filterGroups: FilterGroup<string>[] = [
    { title: ko ? '즐겨찾기' : 'Favorites', options: [option('즐겨찾기')] },
    { title: ko ? '분류' : 'Category', options: filterOptions.filter(value => value !== '전체' && value !== '즐겨찾기' && !storageLocations.includes(value)).map(option) },
    { title: ko ? '보관 위치' : 'Storage', options: storageLocations.map(option) },
  ]
  function changeFilters(next: string[]) {
    if (next.includes('즐겨찾기')) setFavorites(loadFavoriteIngredientIds())
    setCategory(next)
  }

  return <section className="recipe-catalog ingredient-catalog" lang={language}>
    <PageIntro
      backgroundImage={`${import.meta.env.BASE_URL}images/service/04.webp`}
      title={ko ? '식재료' : 'Organizing ingredient info is a chore.. But it has to be done..'}
      description={ko ? '' : 'Search ingredients to find their nutrition and recipes that use them.'}
    />
    <div className="catalog-container catalog-results" id="ingredient-view-panel" {...(ingredientFeatures.viewSwitcher ? { role: 'tabpanel', 'aria-labelledby': `ingredient-view-${view}`, tabIndex: 0 } : {})} aria-busy={loading}>
      {!loading && <div className="catalog-count-row">{view === 'grid' && <p className="catalog-count sr-only" role="status">{ko ? '식재료 ' : 'Ingredients '}<strong>{visible.length}{ko ? '개' : ''}</strong>{query && <span> · “{query}”</span>}</p>}<SelectedFilterChips groups={filterGroups} selected={category} onChange={setCategory} />{isAdmin && <Button onClick={() => requestAccess('/add-ingredient')} variant="link" size="content" className="catalog-intro__subtle-action">{ko ? '식재료 추가' : 'Add ingredient'}</Button>}<div className="catalog-filter-group"><RecipeFilterButton groups={filterGroups} selected={category} onChange={changeFilters} /></div>
        {ingredientFeatures.viewSwitcher && <ContentSwitcher className="ingredient-view-switcher" size="sm" aria-label={ko ? '식재료 보기 방식' : 'Ingredient view'} selectedIndex={view === 'grid' ? 0 : 1} onChange={({ name }) => {
        if (name === 'grid' || name === 'list') changeView(name)
      }}>
        <Switch name="grid" aria-label={ko ? '그리드 보기' : 'Grid view'} title={ko ? '그리드 보기' : 'Grid view'} id="ingredient-view-grid" aria-controls="ingredient-view-panel"><LayoutGrid aria-hidden="true" /></Switch>
        <Switch name="list" aria-label={ko ? '목록 보기' : 'List view'} title={ko ? '목록 보기' : 'List view'} id="ingredient-view-list" aria-controls="ingredient-view-panel"><List aria-hidden="true" /></Switch>
      </ContentSwitcher>}
      </div>}
      {deleteError && <p role="alert">{deleteError}</p>}
      {error && <ContentState variant="inline" error title={ko ? '최신 정보를 불러오지 못했습니다. 저장된 정보를 표시합니다.' : 'Could not load the latest data. Showing available ingredients.'}><Button variant="ghost" size="content" onClick={() => setAttempt(value => value + 1)}>{ko ? '다시 시도' : 'Retry'}</Button></ContentState>}
      {visible.length === 0 ? <ContentState icon="⌕" title={ko ? '찾으시는 재료가 아직 없어요.' : 'We could not find that ingredient.'} description={ko ? '다른 이름으로 검색하거나, 철자를 확인해 보세요.' : 'Try another name or check the spelling.'}><RegistrationActions kind="ingredient" /></ContentState> :
      view === 'list' ? <IngredientTable visibleIds={visible.map(ingredient => ingredient.id)} /> : <div className="ingredient-grid">{visible.map(ingredient => {
        const related = recipes.filter(recipe => !recipe.hidden && recipeContainsIngredient(recipe, ingredient.id))
        const details = presentation(ingredient)
        return <IngredientCard key={ingredient.id} ingredient={ingredient} image={details.image} category={ko ? details.category : english[details.category]} storageLocation={details.storageLocation ? ko ? details.storageLocation : english[details.storageLocation] : undefined} related={related} deleting={deleting.has(ingredient.id)} onDelete={isAdmin ? () => { void deleteIngredient(ingredient.id) } : undefined} onEdit={isAdmin ? () => requestAccess(`/ingredient/${ingredient.id}/edit`) : undefined} />
      })}</div>}
    </div>
    <ScrollTopButton />
  </section>
}
