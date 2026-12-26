import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ScrollTopButton } from '../src/components/ScrollTopButton'
import { LanguageProvider } from '../src/context/LanguageContext'

afterEach(() => { cleanup(); vi.restoreAllMocks(); Object.defineProperty(window, 'scrollY', { configurable: true, value: 0 }) })

it('appears after scrolling down and goes back to the top', () => {
  const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  render(<LanguageProvider><ScrollTopButton /></LanguageProvider>)
  expect(screen.queryByRole('button', { name: '맨 위로' })).toBeNull()
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 900 })
  act(() => { window.dispatchEvent(new Event('scroll')) })
  fireEvent.click(screen.getByRole('button', { name: '맨 위로' }))
  expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' })
})
