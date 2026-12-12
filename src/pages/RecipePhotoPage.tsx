import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ShoppableImage } from '../components/recipe/ShoppableImage'
import { useLanguage } from '../context/LanguageContext'
import { useRecipe } from '../hooks/useRecipe'
import { getRecipeDisplayName } from '../utils/displayNames'
import { recipeGalleryImages } from '../utils/recipeGallery'
import './RecipeDetailPage.css'
import './RecipePhotoPage.css'

const ZOOM_STEPS = [1, 1.25, 1.5, 2, 2.5, 3, 4]

// The large photo view that PC browsers open in its own window.
export function RecipePhotoPage() {
  const { id } = useParams<{ id: string }>()
  const [params] = useSearchParams()
  const { language } = useLanguage()
  const ko = language === 'ko'
  const { recipe, loading } = useRecipe(id)
  const [selected, setSelected] = useState(() => Math.max(0, Math.trunc(Number(params.get('i'))) || 0))
  const [level, setLevel] = useState(0)
  const [ratio, setRatio] = useState(1)
  const viewport = useRef<HTMLDivElement>(null)
  const center = useRef({ x: .5, y: .5 })
  const drag = useRef<{ x: number; y: number } | null>(null)
  const images = recipe ? recipeGalleryImages(recipe) : []
  const index = selected < images.length ? selected : 0
  const image = images[index]
  const name = recipe ? getRecipeDisplayName(recipe, language) : ''
  const zoomBy = (direction: number) => {
    const view = viewport.current
    if (view?.scrollWidth && view.scrollHeight) center.current = { x: (view.scrollLeft + view.clientWidth / 2) / view.scrollWidth, y: (view.scrollTop + view.clientHeight / 2) / view.scrollHeight }
    setLevel(value => Math.max(0, Math.min(ZOOM_STEPS.length - 1, value + direction)))
  }
  const step = (direction: number) => {
    const next = Math.max(0, Math.min(images.length - 1, index + direction))
    if (next !== index) { setSelected(next); setLevel(0) }
  }

  // Zoom around whatever was in the middle of the window.
  useLayoutEffect(() => {
    const view = viewport.current
    if (!view) return
    view.scrollLeft = center.current.x * view.scrollWidth - view.clientWidth / 2
    view.scrollTop = center.current.y * view.scrollHeight - view.clientHeight / 2
  }, [level])
  useEffect(() => { if (name) document.title = name }, [name])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.key === 'Escape') window.close()
      else if (event.key === '+' || event.key === '=') zoomBy(1)
      else if (event.key === '-') zoomBy(-1)
      // While zoomed in, the arrow keys scroll the photo instead.
      else if (level === 0 && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) step(event.key === 'ArrowLeft' ? -1 : 1)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  if (!recipe || !image) return <main className="detail-lightbox photo-window" lang={language}><p className="photo-window-message" role="status">{loading ? (ko ? '불러오는 중...' : 'Loading...') : (ko ? '사진을 불러오지 못했습니다.' : 'Photo unavailable.')}</p></main>

  return <main className="detail-lightbox photo-window" lang={language}>
    <div className="detail-lightbox-topbar">
      <h1 className="detail-lightbox-title">{name}</h1>
      <div className="photo-window-zoom" role="group" aria-label={ko ? '사진 확대·축소' : 'Photo zoom'}>
        <Button type="button" variant="ghost" size="icon" disabled={level === 0} aria-label={ko ? '축소' : 'Zoom out'} onClick={() => zoomBy(-1)}><Minus aria-hidden="true" /></Button>
        <span aria-live="polite">{ZOOM_STEPS[level] * 100}%</span>
        <Button type="button" variant="ghost" size="icon" disabled={level === ZOOM_STEPS.length - 1} aria-label={ko ? '확대' : 'Zoom in'} onClick={() => zoomBy(1)}><Plus aria-hidden="true" /></Button>
      </div>
    </div>
    <div ref={viewport} className={`photo-window-viewport${level ? ' photo-window-viewport--zoomed' : ''}`} tabIndex={0} onPointerDown={event => {
      if (!level || event.pointerType !== 'mouse' || event.button !== 0 || (event.target as HTMLElement).closest('button, a')) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { x: event.clientX, y: event.clientY }
    }} onPointerMove={event => {
      if (!drag.current) return
      event.currentTarget.scrollBy(drag.current.x - event.clientX, drag.current.y - event.clientY)
      drag.current = { x: event.clientX, y: event.clientY }
    }} onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} onLoadCapture={event => {
      const element = event.target
      if (element instanceof HTMLImageElement && element.getAttribute('src') === image.url && element.naturalHeight) setRatio(element.naturalWidth / element.naturalHeight)
    }}>
      <div className="photo-window-canvas" style={{ '--photo-zoom': ZOOM_STEPS[level], '--photo-ratio': ratio } as CSSProperties}>
        <ShoppableImage key={image.id} image={image} tags={recipe.productTags ?? []} alt={name} ko={ko} />
      </div>
    </div>
    <div className="detail-lightbox-footer">
      {images.length > 1 && <div className="recipe-photo-navigation" role="group" aria-label={ko ? '확대 사진 전환' : 'Enlarged photo navigation'}>
        <Button type="button" variant="ghost" size="icon" disabled={index === 0} aria-label={ko ? '이전 사진' : 'Previous photo'} onClick={() => step(-1)}><ChevronLeft aria-hidden="true" /></Button>
        <span aria-live="polite" aria-atomic="true">{index + 1} / {images.length}</span>
        <Button type="button" variant="ghost" size="icon" disabled={index === images.length - 1} aria-label={ko ? '다음 사진' : 'Next photo'} onClick={() => step(1)}><ChevronRight aria-hidden="true" /></Button>
      </div>}
    </div>
  </main>
}
