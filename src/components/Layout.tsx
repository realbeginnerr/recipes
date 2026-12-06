import { SiteHeader } from './SiteHeader'
import { Suspense, useEffect } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { LanguageProvider, useLanguage } from '../context/LanguageContext'
import { SearchProvider } from '../context/SearchContext'
import { AdminProvider } from '../context/AdminContext'
import { SiteFooter } from './SiteFooter'
import { AddPageAccessProvider } from './AddPageAccessProvider'
import { LoadingState } from './feedback/ContentState'
import './SiteLayout.css'

function LayoutContent() {
  const { pathname } = useLocation()
  const { language } = useLanguage()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  const fullWidth = pathname === '/' || pathname === '/about' || pathname === '/recipes' || pathname === '/add-recipe' || pathname === '/blending-tea' || pathname.startsWith('/products/') || pathname.startsWith('/product/') || pathname === '/shop-settings' || pathname === '/recipe-roulette' || pathname === '/ingredients' || pathname === '/resources' || pathname === '/calendar' || pathname.startsWith('/recipe/')
  return <div className="site-shell" lang={language}>
    <SiteHeader />
    <main className={fullWidth ? 'reference-main' : 'site-main'}>
      <Suspense fallback={<LoadingState label={language === 'ko' ? '페이지를 불러오는 중입니다…' : 'Loading page…'} />}>
        <Outlet />
      </Suspense>
    </main>
    <SiteFooter />
  </div>
}

export function Layout() {
  return <AdminProvider><LanguageProvider><SearchProvider><AddPageAccessProvider><LayoutContent /></AddPageAccessProvider></SearchProvider></LanguageProvider></AdminProvider>
}
