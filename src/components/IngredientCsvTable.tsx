import { getIngredientDisplayName } from '../utils/displayNames'
import type { FirestoreIngredient } from '../services/ingredientService'
import { Fragment, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useAdmin } from '../context/AdminContext'
import { useLanguage } from '../context/LanguageContext'
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from './ui/table'
import { Input } from './ui/input'
import { Button } from './ui/button'
import { formatTableNumber } from '../utils/numberFormatting'

const PAGE_SIZE = 20

function baseGrams(ingredient: FirestoreIngredient): number | undefined {
  const units: Record<string, number | undefined> = {
    g: 1, oz: 28.3495, lbs: 453.592,
    T: ingredient.gramsPerTbsp, tbsp: ingredient.gramsPerTbsp,
    t: ingredient.gramsPerTsp, tsp: ingredient.gramsPerTsp,
    cup: ingredient.gramsPerCup, '컵': ingredient.gramsPerCup,
    each: ingredient.gramsPerEach, '개': ingredient.gramsPerEach,
    can: ingredient.gramsPerCan, '캔': ingredient.gramsPerCan,
    pack: ingredient.gramsPerPack, '팩': ingredient.gramsPerPack,
  }
  const grams = units[ingredient.baseUnit]
  return grams && ingredient.baseAmount > 0 ? ingredient.baseAmount * grams : undefined
}

function format(value: number | undefined) {
  return value !== undefined && Number.isFinite(value) ? formatTableNumber(value) : 'N/A'
}

/** First, last and the pages next to the current one; 0 marks a gap. */
function pageItems(page: number, count: number) {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1)
  const start = Math.max(2, Math.min(page - 1, count - 4))
  const middle = page <= 4 ? [2, 3, 4, 5] : page >= count - 3 ? [count - 4, count - 3, count - 2, count - 1] : [start, start + 1, start + 2]
  return [1, ...(middle[0] > 2 ? [0] : []), ...middle, ...(middle[middle.length - 1] < count - 1 ? [0] : []), count]
}

export function IngredientCsvTable({ ingredients }: { ingredients: FirestoreIngredient[] }) {
  const { language } = useLanguage()
  const ko = language === 'ko'
  const { isAdmin } = useAdmin()
  const [sort, setSort] = useState({ column: 0, ascending: true })
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const root = useRef<HTMLDivElement>(null)
  // Sorting uses the stored values so a row does not move while its grams are being typed.
  const rows = ingredients.map(ingredient => {
    const grams = baseGrams(ingredient)
    const quantity = (perUnit?: number) => grams !== undefined && perUnit && perUnit > 0 ? grams / perUnit : undefined
    return {
      ingredient,
      name: getIngredientDisplayName(ingredient, ko ? 'ko' : 'en'),
      values: [grams, ingredient.carbs, ingredient.protein, ingredient.fat, quantity(ingredient.gramsPerTbsp), quantity(ingredient.gramsPerTsp), quantity(ingredient.gramsPerCup), quantity(ingredient.gramsPerEach), quantity(ingredient.gramsPerCan ?? ingredient.gramsPerPack)],
    }
  }).sort((a, b) => {
    let comparison: number
    if (sort.column === 0) comparison = a.name.localeCompare(b.name, language, { numeric: true })
    else {
      const left = a.values[sort.column - 1]
      const right = b.values[sort.column - 1]
      const leftMissing = left === undefined || !Number.isFinite(left)
      const rightMissing = right === undefined || !Number.isFinite(right)
      if (leftMissing || rightMissing) return Number(leftMissing) - Number(rightMissing)
      comparison = left! - right!
    }
    return (sort.ascending ? comparison : -comparison) || a.name.localeCompare(b.name, language)
  })
  // A new search, filter or sort order starts again from the first page.
  const resetKey = `${sort.column}:${sort.ascending}:${ingredients.map(ingredient => ingredient.id).join('|')}`
  const [paging, setPaging] = useState({ key: resetKey, page: 1 })
  if (paging.key !== resetKey) setPaging({ key: resetKey, page: 1 })
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const page = paging.key === resetKey ? Math.min(paging.page, pageCount) : 1
  function changePage(next: number) {
    setPaging({ key: resetKey, page: next })
    root.current?.scrollIntoView?.({ block: 'start' })
  }
  const headings = ko
    ? ['재료명', 'g', '탄수화물(g)', '단백질(g)', '지방(g)', 'T', 't', 'cup', '개/장', '병/캔/팩']
    : ['Ingredient', 'g', 'Carbs (g)', 'Prot. (g)', 'Fat (g)', 'T', 't', 'cup', 'Piece/sheet', 'Bottle/can/pack']
  return <div ref={root} className="ingredient-csv">
    <div className="table-container table-container--sticky-header ingredient-csv-table">
      <Table className="data-table" data-ingredient-fill="">
        <TableHeader><TableRow>{headings.map((heading, column) => {
          const active = sort.column === column
          const Icon = active ? (sort.ascending ? ArrowUp : ArrowDown) : ArrowUpDown
          const ascending = active ? !sort.ascending : true
          return <TableHead key={heading} scope="col" aria-sort={active ? (sort.ascending ? 'ascending' : 'descending') : 'none'}>
            <button type="button" className="inline-flex cursor-pointer items-center gap-1 rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
              aria-label={`${heading} ${ko ? (ascending ? '오름차순 정렬' : '내림차순 정렬') : (ascending ? 'sort ascending' : 'sort descending')}`}
              onClick={() => setSort({ column, ascending })}>
              <span>{heading.split(/(?=\()|(?<=\/)/).map((part, index) => <Fragment key={index}>{index > 0 && <wbr />}{part}</Fragment>)}</span><Icon className={`size-3 shrink-0 ${active ? 'text-primary' : 'text-muted-foreground/50'}`} aria-hidden="true" />
            </button>
          </TableHead>
        })}</TableRow></TableHeader>
        <TableBody>{rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(({ ingredient, name, values }) => {
          const grams = values[0]
          const amount = amounts[ingredient.id]
          const factor = amount !== undefined && grams ? Number(amount) / grams : 1
          return <TableRow key={ingredient.id}>
            <TableCell>{isAdmin
              ? <Link className="ingredient-name-link" to={`/ingredient/${encodeURIComponent(ingredient.id)}/edit`} target="_blank" rel="noopener noreferrer" title={ko ? '식재료 수정 (새 탭)' : 'Edit ingredient (new tab)'}>{name}</Link>
              : name}</TableCell>
            {values.map((value, index) => {
              const display = format(value === undefined ? undefined : value * factor)
              return <TableCell key={index} data-label={headings[index + 1]}>{index === 0 && grams !== undefined
                ? <Input density="compact" type="number" min="0" step="any" inputMode="decimal" aria-label={`${name} g`} value={amount ?? String(grams)}
                  onChange={event => {
                    const next = event.target.value
                    setAmounts(current => ({ ...current, [ingredient.id]: next === '' ? '' : String(Math.max(0, Number(next) || 0)) }))
                  }}
                  onBlur={() => {
                    // An emptied field goes back to the stored amount.
                    if (amount === '') setAmounts(({ [ingredient.id]: _empty, ...rest }) => rest)
                  }} />
                : display === 'N/A' ? <span className="text-[#CDD2CF]">{display}</span> : display}</TableCell>
            })}
          </TableRow>
        })}</TableBody>
      </Table>
    </div>
    {pageCount > 1 && <nav className="ingredient-pagination" aria-label={ko ? '식재료 페이지 이동' : 'Ingredient pages'}>
      <Button type="button" variant="ghost" size="icon-sm" aria-label={ko ? '이전 페이지' : 'Previous page'} disabled={page === 1} onClick={() => changePage(page - 1)}><ChevronLeft aria-hidden="true" /></Button>
      {pageItems(page, pageCount).map((item, index) => item === 0
        ? <span key={`gap-${index}`} aria-hidden="true">…</span>
        : <Button key={item} type="button" variant={item === page ? 'default' : 'ghost'} size="icon-sm" aria-current={item === page ? 'page' : undefined} aria-label={ko ? `${item}페이지` : `Page ${item}`} onClick={() => changePage(item)}>{item}</Button>)}
      <Button type="button" variant="ghost" size="icon-sm" aria-label={ko ? '다음 페이지' : 'Next page'} disabled={page === pageCount} onClick={() => changePage(page + 1)}><ChevronRight aria-hidden="true" /></Button>
    </nav>}
  </div>
}
