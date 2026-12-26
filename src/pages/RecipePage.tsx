import { CalendarDays, Images, LayoutGrid } from 'lucide-react'
import { CalendarPage } from './CalendarPage'
import { PhotoGallery } from '../components/PhotoGallery'
import { resolveRecipeImage } from '../utils/recipeImage'
import { RecipeFilterButton, SelectedFilterChips, type FilterGroup } from '../components/RecipeFilter'
import { getIngredientDisplayName, getRecipeDisplayName } from '../utils/displayNames'
import { useUiCopy } from '../context/LanguageContext'
import { useAddPageAccess } from '../components/AddPageAccessProvider'
import { ContentState, LoadingState } from '../components/feedback/ContentState'
import { RegistrationActions } from '../components/catalog/RegistrationRequestButton'
import { PageIntro, CatalogToolbar, CategoryFilter, SearchField, SortSelect } from '../components/catalog/CatalogControls'
import { Button } from '@/components/ui/button'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { useSearch } from '../context/SearchContext'
import { useAdmin } from '../context/AdminContext'
import { RecipeGrid } from '../components/recipe/RecipeGrid'
import { recipes as staticRecipes } from '../data/recipe'
import { recipeMatchesSearch } from '../utils/search'
import { recipeContainsIngredient } from '../utils/recipeIngredients'
import { ingredientById } from '../data/ingredientCache'
import { loadRecipesFromFirestore, mergeStaticAndFirestoreRecipes } from '../services/recipeService'
import { loadIngredientsFromFirestore } from '../services/ingredientService'
import { loadProducts } from '../services/productService'
import { recipeCategories, categoryEnglish, getRecipeCategories, type RecipeCategory } from '../utils/recipeCategory'
import { proteinFilters, proteinEnglish, isProteinFilter, recipeHasProtein, type ProteinFilter } from '../utils/recipeProtein'
import { cookedFilters, cookedEnglish, isCookedFilter, recipeMatchesCookedFilter, type CookedFilter } from '../utils/recipeCookedFilter'
import { teaCategoryEnglish, getTeaTags, type TeaCategory } from '../utils/teaCategory'
import type { Recipe } from '../types'
import './RecipePage.css'

function recipePageSize() {
  // Cards per batch: PC shows 4 columns x 10 rows, narrower screens 2 columns x 5 rows.
  return window.matchMedia('(min-width: 1024px)').matches ? 40 : 10
}

type RecipeChip = RecipeCategory | ProteinFilter | CookedFilter
type ListView = { category: RecipeChip[]; teaCategory: TeaCategory; sortOrder: string; limit: number; scrollY: number; uncookedOnly?: boolean }
function matchesChips(recipe: Recipe, chips: readonly RecipeChip[]) {
  const proteins = chips.filter(isProteinFilter)
  const cooked = chips.filter(isCookedFilter)
  const kinds: readonly string[] = chips.filter(chip => !isProteinFilter(chip) && !isCookedFilter(chip))
  return (!proteins.length || proteins.some(chip => recipeHasProtein(recipe, chip)))
    && (!cooked.length || cooked.some(chip => recipeMatchesCookedFilter(recipe, chip)))
    && (!kinds.length || getRecipeCategories(recipe).some(value => kinds.includes(value) || (value === '차' && kinds.includes('음료'))))
}
function cachedListView(key: string): ListView | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) ?? 'null')
    return value && Array.isArray(value.category) && value.category.every((item: RecipeChip) => isProteinFilter(item) || isCookedFilter(item) || recipeCategories.includes(item))
      && typeof value.teaCategory === 'string' && typeof value.sortOrder === 'string' && Number.isSafeInteger(value.limit) && value.limit > 0
      && Number.isFinite(value.scrollY) && value.scrollY >= 0 ? value : null
  } catch { return null }
}

export function RecipePage({ blendingTea = false }: { blendingTea?: boolean }) {
  const copy = useUiCopy()
  const { requestAccess } = useAddPageAccess()
  const { homeVersion, resetHome } = useSearch()
  const location = useLocation()
  const navigationType = useNavigationType()
  const cacheKey = `recipe-list:${blendingTea ? 'shop' : 'recipes'}:${location.key}`
  const [restoredView] = useState(() => navigationType === 'POP' ? cachedListView(cacheKey) : null)
  const [searchParams, setSearchParams] = useSearchParams()
  const appliedSearch = searchParams.get('q') ?? ''
  const ingredientId = searchParams.get('ingredient') ?? ''
  // The recipe page opens on the cooking calendar; the address says when the list was chosen. Search results are always a list.
  const chosenView = searchParams.get('view')
  const viewMode = blendingTea || appliedSearch || ingredientId || chosenView === 'list' ? 'list' : chosenView === 'photo' ? 'photo' : 'calendar'
  const calendarView = viewMode === 'calendar'
  const photoView = viewMode === 'photo'
  const showView = (view: 'photo' | 'calendar' | 'list') => setSearchParams({ view }, { replace: true })
  const { language } = useLanguage()
  const { isAdmin } = useAdmin()
  const ko = language === 'ko'
  const itemLabel = blendingTea ? (ko ? '차' : 'Tea') : (ko ? '레시피' : 'Recipes')
  const selectedIngredient = ingredientById.get(ingredientId)
  const ingredientName = selectedIngredient ? getIngredientDisplayName(selectedIngredient, language) : ingredientId
  const [recipes, setRecipes] = useState<Recipe[]>(staticRecipes)
  const [category, setCategory] = useState<RecipeChip[]>(restoredView?.category ?? [])
  const [teaCategory, setTeaCategory] = useState<TeaCategory>(restoredView?.teaCategory ?? '전체')
  const [sortOrder, setSortOrder] = useState(() => {
    const saved = restoredView?.sortOrder
    // Recipes no longer offer registration-date sorts; a view saved with one falls back.
    return saved && (blendingTea || !saved.startsWith('date')) ? saved : 'cooked-desc'
  })
  const [uncookedOnly, setUncookedOnly] = useState(restoredView?.uncookedOnly === true)
  const [loading, setLoading] = useState(true)
  const [loadFailed, setLoadFailed] = useState(false)
  const [loadAttempt, setLoadAttempt] = useState(0)
  const [pageSize, setPageSize] = useState(() => blendingTea ? 8 : recipePageSize())
  const [limit, setLimit] = useState(() => restoredView?.limit ?? (blendingTea ? 8 : recipePageSize()))
  const view = useRef<ListView>({ category, teaCategory, sortOrder, limit, uncookedOnly, scrollY: restoredView?.scrollY ?? 0 })
  view.current = { category, teaCategory, sortOrder, limit, uncookedOnly, scrollY: view.current.scrollY }
  useEffect(() => {
    const store = () => {
      view.current.scrollY = window.scrollY
      try { sessionStorage.setItem(cacheKey, JSON.stringify(view.current)) } catch { /* Browsing still works without storage. */ }
    }
    window.addEventListener('scroll', store, { passive: true })
    return () => { store(); window.removeEventListener('scroll', store) }
  }, [cacheKey])
  useEffect(() => {
    if (loading || loadFailed || !restoredView) return
    const frame = requestAnimationFrame(() => window.scrollTo(0, restoredView.scrollY))
    return () => cancelAnimationFrame(frame)
  }, [loading, loadFailed, restoredView])
  useEffect(() => {
    if (blendingTea) return
    const media = window.matchMedia('(min-width: 1024px)')
    const update = () => {
      const next = recipePageSize()
      setPageSize(next)
      setLimit(current => Math.max(current, next))
    }
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [blendingTea])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoading(true)
      setLoadFailed(false)
      try {
        await loadIngredientsFromFirestore()
        const docs = await loadRecipesFromFirestore()
        const products = blendingTea ? await loadProducts(isAdmin) : []
        const productCards: Recipe[] = products.map(product => ({ id: `product-${product.id}`, productId: product.seo.slug || product.id, productPricing: product.pricing, productDescription: product.description, catalogOrder: product.order, catalog: 'tea', categories: ['차'], teaTags: product.teaTags, name: product.name, nameKo: product.name, imageUrl: product.images[0]?.url ?? '', imageUrls: product.images.map(image => image.url), items: [], memo: [product.summary, ...product.teaTags].join(' '), createdAt: product.createdAt, hidden: product.draft || product.visibility === 'private' }))
        if (!cancelled) setRecipes([...mergeStaticAndFirestoreRecipes(staticRecipes, docs), ...productCards])
      } catch {
        if (!cancelled) setLoadFailed(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    void load()
    return () => { cancelled = true }
  }, [loadAttempt, blendingTea, isAdmin])

  const visibleRecipes = useMemo(() => recipes
    .filter(recipe => isAdmin || !recipe.hidden)
    .filter(recipe => blendingTea ? recipe.catalog === 'tea' || getRecipeCategories(recipe).includes('차') : recipe.catalog !== 'tea')
    // Chips of one kind widen the list, different kinds narrow it (e.g. 소고기 + 한식 = Korean beef dishes).
    .filter(recipe => matchesChips(recipe, category))
    .filter(recipe => !uncookedOnly || recipeMatchesCookedFilter(recipe, '아직 요리 전'))
    .filter(recipe => !photoView || Boolean(resolveRecipeImage(recipe)))
    .filter(recipe => !blendingTea || teaCategory === '전체' || getTeaTags(recipe).includes(teaCategory))
    .filter(recipe => !appliedSearch || recipeMatchesSearch(recipe, appliedSearch))
    .filter(recipe => !ingredientId || recipeContainsIngredient(recipe, ingredientId))
    .sort((a, b) => {
      if (sortOrder.startsWith('alpha')) {
        const result = getRecipeDisplayName(a, language).localeCompare(getRecipeDisplayName(b, language), language)
        return sortOrder === 'alpha-asc' ? result : -result
      }
      if (sortOrder === 'cooked-desc') {
        const aTime = a.lastCookedAt ?? ''
        const bTime = b.lastCookedAt ?? ''
        if (aTime !== bTime) return bTime.localeCompare(aTime)
        return (b.createdAt ?? 0) - (a.createdAt ?? 0)
      }
      if (sortOrder === 'cooked-asc') {
        // Recipes never cooked stay at the end.
        const aTime = a.lastCookedAt ?? ''
        const bTime = b.lastCookedAt ?? ''
        if (aTime !== bTime) return !aTime ? 1 : !bTime ? -1 : aTime.localeCompare(bTime)
        return (a.createdAt ?? 0) - (b.createdAt ?? 0)
      }
      const result = (a.createdAt ?? 0) - (b.createdAt ?? 0)
      return sortOrder === 'date-asc' ? result : -result
    }), [recipes, category, teaCategory, appliedSearch, ingredientId, isAdmin, sortOrder, ko, language, blendingTea, uncookedOnly, photoView])

  const criteria = JSON.stringify([category, teaCategory, appliedSearch, ingredientId, sortOrder, homeVersion, blendingTea, uncookedOnly])
  const previousCriteria = useRef(criteria)
  useEffect(() => {
    if (previousCriteria.current === criteria) return
    previousCriteria.current = criteria
    setLimit(blendingTea ? 8 : recipePageSize())
  }, [criteria, blendingTea])
  const previousHome = useRef(homeVersion)
  useEffect(() => {
    if (previousHome.current === homeVersion) return
    previousHome.current = homeVersion
    setCategory([]); setTeaCategory('전체'); setSortOrder('cooked-desc'); setUncookedOnly(false)
    if (searchParams.has('q') || searchParams.has('ingredient')) setSearchParams(current => {
      const next = new URLSearchParams(current)
      next.delete('q')
      next.delete('ingredient')
      return next
    })
    window.scrollTo(0, 0)
  }, [homeVersion, searchParams, setSearchParams])
  const hasMore = limit < visibleRecipes.length
  const sortSelect = <SortSelect label={blendingTea ? (ko ? '상품 정렬' : 'Sort products') : (ko ? '레시피 정렬' : 'Sort recipes')} value={blendingTea && sortOrder === 'cooked-desc' ? 'date-desc' : sortOrder} options={[ ...(blendingTea ? [{ value: 'date-desc', label: ko ? '최근 등록순' : 'Newest first' }, { value: 'date-asc', label: ko ? '오래된 등록순' : 'Oldest first' }] : [{ value: 'cooked-desc', label: ko ? '최근 요리순' : 'Recently cooked' }, { value: 'cooked-asc', label: ko ? '옛날 요리순' : 'Cooked long ago' }]), { value: 'alpha-asc', label: ko ? 'ㄱ→ㅎ' : 'A→Z' }, { value: 'alpha-desc', label: ko ? 'ㅎ→ㄱ' : 'Z→A' }]} onValueChange={setSortOrder} />
  const filterGroups: FilterGroup<RecipeChip>[] = [
    { title: ko ? '주재료' : 'Protein', options: proteinFilters.map(value => ({ value, label: ko ? value : proteinEnglish[value] })) },
    { title: ko ? '요리 여부' : 'Cooked', options: cookedFilters.map(value => ({ value, label: ko ? value : cookedEnglish[value] })) },
    { title: ko ? '종류' : 'Category', options: recipeCategories.filter(value => value !== '전체' && value !== '차').map(value => ({ value: value as RecipeChip, label: ko ? value : categoryEnglish[value as keyof typeof categoryEnglish] })) },
  ]

  return <section className="recipe-catalog recipe-list-catalog" lang={language}>
    <PageIntro
      backgroundImage={blendingTea ? `${import.meta.env.BASE_URL}images/service/tea-header.webp` : `${import.meta.env.BASE_URL}images/service/04.webp`}
      title={blendingTea ? copy("나중에 사려고 찜해둔 것들") : (ko ? '레시피' : 'Gotta eat something tasty tomorrow too')}
      description={blendingTea ? '' : (ko ? '' : 'Find the recipe you’re craving with categories and search.')}
    />
    {blendingTea && <CatalogToolbar>
      <CategoryFilter<TeaCategory> label={ko ? '상품 분류' : 'Product categories'} value={teaCategory} options={(['전체', '그릇', '수저', '매트', '기타'] as const).map(value => ({ value, label: ko ? value : teaCategoryEnglish[value] }))} onValueChange={setTeaCategory} />
      {blendingTea && <SearchField label={ko ? '검색' : 'Search'} value={appliedSearch} onValueChange={value => setSearchParams(current => {
        const next = new URLSearchParams(current)
        if (value) next.set('q', value)
        else next.delete('q')
        return next
      }, { replace: true })} />}
      {sortSelect}
    </CatalogToolbar>}
    <div className={calendarView ? "catalog-container catalog-results catalog-results--calendar" : "catalog-container catalog-results"} aria-busy={loading && !calendarView}>
      {ingredientId && <p className="catalog-count">{ko ? `${ingredientName} 포함 레시피` : `Recipes with ${ingredientName}`} · <Button variant="link" size="content" onClick={() => setSearchParams(current => {
        const next = new URLSearchParams(current)
        next.delete('ingredient')
        return next
      })}>{ko ? '재료 필터 해제' : 'Clear ingredient filter'}</Button></p>}
      {!loading && <div className="catalog-count-row"><p className={blendingTea ? 'catalog-count' : 'catalog-count sr-only'} role="status">{itemLabel} <strong>{visibleRecipes.length}{ko ? '개' : ''}</strong>{appliedSearch && <span> · “{appliedSearch}”</span>}</p>{!blendingTea && <SelectedFilterChips groups={filterGroups} selected={category} onChange={setCategory} />}{isAdmin && !blendingTea && <Button onClick={() => requestAccess('/add-recipe')} variant="link" size="content" className="catalog-intro__subtle-action">{ko ? '레시피 추가' : 'Add recipe'}</Button>}{!blendingTea && <><div className="catalog-filter-group"><label className="catalog-uncooked-only"><input type="checkbox" checked={uncookedOnly} onChange={event => setUncookedOnly(event.target.checked)} />{ko ? '요리 날짜 없는 것만 보기' : 'Only without cooking dates'}</label><RecipeFilterButton groups={filterGroups} selected={category} onChange={setCategory} /></div><div className="catalog-view-group">{sortSelect}<div className="catalog-view-switch" role="group" aria-label={ko ? '보기 방식' : 'View'}>
        <Button type="button" variant="ghost" size="icon" aria-label={ko ? '사진만 보기' : 'Photo view'} title={ko ? '사진만 보기' : 'Photo view'} aria-pressed={photoView} onClick={() => showView('photo')}><Images aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={ko ? '캘린더로 보기' : 'Calendar view'} title={ko ? '캘린더로 보기' : 'Calendar view'} aria-pressed={calendarView} onClick={() => showView('calendar')}><CalendarDays aria-hidden="true" /></Button>
        <Button type="button" variant="ghost" size="icon" aria-label={ko ? '목록으로 보기' : 'List view'} title={ko ? '목록으로 보기' : 'List view'} aria-pressed={viewMode === 'list'} onClick={() => showView('list')}><LayoutGrid aria-hidden="true" /></Button>
      </div></div></>}</div>}
      {calendarView ? null : loadFailed ? <ContentState error title={ko ? `${itemLabel}를 불러오지 못했습니다` : `Unable to load ${itemLabel.toLowerCase()}`}><Button className="catalog-primary" onClick={() => setLoadAttempt(n => n + 1)}>{ko ? '다시 시도' : 'Try again'}</Button></ContentState>
        : loading ? <LoadingState skeleton label={ko ? `${itemLabel} 불러오는 중` : `Loading ${itemLabel.toLowerCase()}`} />
        : visibleRecipes.length === 0 ? <ContentState icon={blendingTea ? '🍵' : '🥗'} title={ko ? `조건에 맞는 ${blendingTea ? '차' : itemLabel}가 없어요` : `No ${itemLabel.toLowerCase()} match your selection`} description={ko ? '필터를 조정하거나 새로운 항목을 등록해보세요.' : 'Try adjusting your filters or adding a new item.'}><div className="catalog-empty-actions"><Button className="catalog-primary" onClick={() => { setCategory([]); setUncookedOnly(false); setSearchParams(blendingTea ? {} : { view: photoView ? 'photo' : 'list' }); resetHome() }}>{ko ? '필터 초기화' : 'Reset filters'}</Button>{!blendingTea && <RegistrationActions kind="recipe" />}</div></ContentState>
        : photoView ? <PhotoGallery recipes={visibleRecipes} />
        : <><RecipeGrid recipes={visibleRecipes.slice(0, limit)} variant={blendingTea ? 'product' : 'recipe'} />{(hasMore || blendingTea) && <div className="catalog-end">{hasMore ? <Button variant="ghost" size="content" type="button" onClick={() => setLimit(n => n + pageSize)}>{ko ? `${itemLabel} 더 보기` : `Load more ${itemLabel.toLowerCase()}`}</Button> : <span>🎉 {ko ? '차를 모두 둘러봤어요!' : 'You’ve seen all the tea!'}</span>}</div>}</>}
    </div>
    {calendarView && <CalendarPage embedded filter={recipe => matchesChips(recipe, category) && (!uncookedOnly || recipeMatchesCookedFilter(recipe, '아직 요리 전'))} />}
  </section>
}
