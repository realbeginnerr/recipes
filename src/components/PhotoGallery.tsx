import { Link } from 'react-router-dom'
import { useLanguage } from '../context/LanguageContext'
import { getRecipeDisplayName } from '../utils/displayNames'
import { resolveRecipeImage } from '../utils/recipeImage'
import { FoodImage } from './FoodImage'
import type { Recipe } from '../types'

// Photos and names only; recipes without a photo are left out by the caller.
export function PhotoGallery({ recipes }: { recipes: readonly Recipe[] }) {
  const { language } = useLanguage()
  return <ul className="photo-gallery">{recipes.map(recipe => {
    const name = getRecipeDisplayName(recipe, language)
    return <li key={recipe.id}><Link to={`/recipe/${encodeURIComponent(recipe.id)}`}>
      <span className="photo-gallery__image"><FoodImage src={resolveRecipeImage(recipe)} alt="" /></span>
      <span className="photo-gallery__name">{name}</span>
    </Link></li>
  })}</ul>
}
