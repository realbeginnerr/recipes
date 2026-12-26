import { useState } from 'react'
import { ListFilter, XIcon } from 'lucide-react'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { useLanguage } from '../context/LanguageContext'

export type FilterGroup<T extends string> = { title: string; options: readonly { value: T; label: string }[] }

// Icon button that opens every filter chip in a popup.
export function RecipeFilterButton<T extends string>({ groups, selected, onChange }: {
  groups: readonly FilterGroup<T>[]
  selected: readonly T[]
  onChange: (next: T[]) => void
}) {
  const { language } = useLanguage()
  const ko = language === 'ko'
  const [open, setOpen] = useState(false)
  // Choices made in the popup stay here until 완료; closing it any other way drops them.
  const [draft, setDraft] = useState<readonly T[]>(selected)
  const label = ko ? '필터' : 'Filters'
  const toggle = (value: T) => setDraft(current => current.includes(value) ? current.filter(item => item !== value) : [...current, value])
  const show = () => { setDraft(selected); setOpen(true) }
  const apply = () => { onChange([...draft]); setOpen(false) }

  return <>
    <Button type="button" variant="outline" size="icon" className="catalog-filter-button" aria-label={label} title={label} aria-haspopup="dialog" onClick={show}><ListFilter aria-hidden="true" /></Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="catalog-filter-dialog" lang={language}>
        <DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>
        {/* '전체' is what is chosen when nothing else is. */}
        <div className="catalog-filter-dialog__chips"><Button type="button" variant="filter" size="compact" aria-pressed={draft.length === 0} onClick={() => setDraft([])}>{ko ? '전체' : 'All'}</Button></div>
        {groups.map(group => <div key={group.title} role="group" aria-label={group.title}>
          <p className="catalog-filter-dialog__title">{group.title}</p>
          <div className="catalog-filter-dialog__chips">{group.options.map(option => <Button key={option.value} type="button" variant="filter" size="compact" aria-pressed={draft.includes(option.value)} onClick={() => toggle(option.value)}>{option.label}</Button>)}</div>
        </div>)}
        <div className="catalog-filter-dialog__actions">
          <Button type="button" variant="ghost" disabled={draft.length === 0} onClick={() => setDraft([])}>{ko ? '모두 해제' : 'Clear all'}</Button>
          <Button type="button" onClick={apply}>{ko ? '완료' : 'Done'}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>
}

// The chosen chips; pressing one (its × mark) removes it.
export function SelectedFilterChips<T extends string>({ groups, selected, onChange }: {
  groups: readonly FilterGroup<T>[]
  selected: readonly T[]
  onChange: (next: T[]) => void
}) {
  const { language } = useLanguage()
  const ko = language === 'ko'
  const names = new Map(groups.flatMap(group => group.options.map(option => [option.value, option.label] as const)))
  return <div className="catalog-selected-chips" data-empty={!selected.length || undefined} role="group" aria-label={ko ? '선택한 필터' : 'Selected filters'}>
    {!selected.length && <Button type="button" variant="filter" size="compact" aria-pressed="true">{ko ? '전체' : 'All'}</Button>}
    {selected.map(value => <Button key={value} type="button" variant="filter" size="compact" aria-pressed="true" aria-label={ko ? `${names.get(value) ?? value} 해제` : `Remove ${names.get(value) ?? value}`} onClick={() => onChange(selected.filter(item => item !== value))}>
      {names.get(value) ?? value}<XIcon aria-hidden="true" />
    </Button>)}
  </div>
}
