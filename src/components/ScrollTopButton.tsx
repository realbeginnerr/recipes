import { useEffect, useState } from 'react'
import { ArrowUp } from 'lucide-react'
import { useLanguage } from '../context/LanguageContext'
import { Button } from './ui/button'
import './ScrollTopButton.css'

// Floating button that appears once the page has been scrolled down a way.
export function ScrollTopButton() {
  const { language } = useLanguage()
  const [shown, setShown] = useState(false)
  useEffect(() => {
    const update = () => setShown(window.scrollY > 400)
    update()
    window.addEventListener('scroll', update, { passive: true })
    return () => window.removeEventListener('scroll', update)
  }, [])
  if (!shown) return null
  const label = language === 'ko' ? '맨 위로' : 'Back to top'
  return <Button type="button" size="icon" className="scroll-top-button" aria-label={label} title={label} onClick={() => window.scrollTo({ top: 0, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}><ArrowUp aria-hidden="true" /></Button>
}
