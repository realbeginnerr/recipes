import { afterEach } from 'vitest'
import { cleanup, configure } from '@testing-library/react'
import { clearReadCache } from '../src/services/readCache'
configure({ asyncUtilTimeout: 10000 })
afterEach(cleanup)
afterEach(clearReadCache)
Element.prototype.scrollIntoView = () => {}
window.confirm = () => true
window.matchMedia = query => ({ matches: false, media: query, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })
