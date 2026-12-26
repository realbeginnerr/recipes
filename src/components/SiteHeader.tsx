import { useUiCopy } from '../context/LanguageContext'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { EllipsisVertical } from 'lucide-react'
import { Button } from './ui/button'
import { LanguageToggle } from './LanguageToggle'
import { HeaderSearch } from './HeaderSearch'
import { useAddPageAccess } from './AddPageAccessProvider'
import { useLanguage } from '../context/LanguageContext'
import { useSearch } from '../context/SearchContext'
import { useAdmin } from '../context/AdminContext'
import './SiteHeader.css'
import { INSTAGRAM_DM_URL } from '../constants/contact'
import { shopFeatures } from '../constants/shopFeatures'

export function SiteHeader() {
  const copy = useUiCopy()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { language } = useLanguage()
  const { resetHome } = useSearch()
  const { isAdmin, logout } = useAdmin()
  const { requestAccess } = useAddPageAccess()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const ko = language === 'ko'
  const links = [
    { to: '/calendar', label: ko ? '캘린더' : 'Calendar', end: false },
    { to: '/recipes', label: ko ? '레시피' : 'Recipes', end: false },
    { to: '/ingredients', label: ko ? '식재료' : 'Ingredients', end: false },
    ...(shopFeatures.enabled ? [{ to: '/blending-tea', label: 'Shop', end: false }] : []),
    { to: '/about', label: 'About', end: false },
  ]
  useEffect(() => { setMenuOpen(false) }, [pathname])
  // On phones these stay in the header; every other link moves into the "more" menu.
  const primary = ['/calendar', '/recipes', '/ingredients']
  const renderLinks = (items: typeof links) => items.map(link => <NavLink key={link.to} to={link.to} end={link.end}
    className={({ isActive }) => [primary.includes(link.to) ? '' : 'is-secondary', isActive || (link.to === '/recipes' && pathname.startsWith('/recipe/')) || (link.to === '/blending-tea' && (pathname.startsWith('/product/') || pathname.startsWith('/products/') || pathname === '/shop-settings')) ? 'is-active' : ''].filter(Boolean).join(' ')}
    onClick={() => { if (link.to === '/recipes') resetHome(); setMenuOpen(false) }}>{link.label}</NavLink>)
  const contactLink = <a className="is-secondary" href={INSTAGRAM_DM_URL} target="_blank" rel="noopener noreferrer" onClick={() => setMenuOpen(false)}>Contact</a>
  const adminLink = <Button variant="ghost" size="content" className={`reference-admin-link${pathname === '/admin' ? ' is-active' : ''}`} onClick={async () => {
    setMenuOpen(false)
    if (isAdmin) {
      try { await logout(); navigate('/') } catch (error) { console.error('Admin logout failed', error) }
      return
    }
    requestAccess('/admin')
  }}>{isAdmin ? (ko ? '로그아웃' : 'Sign out') : (ko ? '관리자' : 'Admin')}</Button>
  return <header className="reference-header" onKeyDown={event => { if (event.key === 'Escape') { setMenuOpen(false); menuButton.current?.focus() } }}>
      <div className="reference-container reference-header-inner">
        <Link className="reference-brand" to="/calendar" onClick={() => resetHome()} aria-label={copy("T's Recipe 홈")}>
          T'S RECIPE
        </Link>
        <nav className="reference-main-nav" aria-label={ko ? '주 메뉴' : 'Main navigation'}>{renderLinks(links)}{contactLink}</nav>
        <div className="reference-header-tools"><HeaderSearch /><div className="reference-language-toggle">{adminLink}<LanguageToggle /></div></div>
        <Button variant="ghost" size="menu" ref={menuButton} className="reference-menu-toggle" aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={ko ? (menuOpen ? '더보기 닫기' : '더보기') : 'More'} onClick={() => setMenuOpen(value => !value)}><EllipsisVertical aria-hidden="true" /></Button>
      </div>
      {menuOpen && <nav className="reference-mobile-nav" id="mobile-navigation" aria-label={ko ? '더보기 메뉴' : 'More menu'}>{renderLinks(links.filter(link => !primary.includes(link.to)))}{contactLink}<div className="reference-mobile-language-toggle">{adminLink}<LanguageToggle /></div></nav>}
    </header>
}
