import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { searchPlaces } from '../../api/client'
import type { Place } from '../../api/types'

const MIN_QUERY = 3

interface Props {
  label: string
  value: Place | null
  onChange: (place: Place | null) => void
  error?: string
}

export function PlaceField({ label, value, onChange, error }: Props) {
  const id = useId()
  const [typed, setTyped] = useState('')
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const text = value ? value.label : typed

  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), 250)
    return () => clearTimeout(timer)
  }, [typed])

  const showList = open && !value && query.length >= MIN_QUERY && typed.trim() !== ''
  const search = useQuery({
    queryKey: ['places', query],
    queryFn: ({ signal }) => searchPlaces(query, signal),
    enabled: showList,
    staleTime: Infinity,
  })
  const places = search.data ?? []

  function choose(place: Place) {
    onChange(place)
    setOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === 'Escape') setOpen(false)
    if (!showList || !places.length) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((active + step + places.length) % places.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(places[Math.min(active, places.length - 1)])
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1 block font-semibold">
        {label}
      </label>
      <input
        id={id}
        className="field"
        role="combobox"
        aria-expanded={showList}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={showList && places.length ? `${id}-${active}` : undefined}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : undefined}
        autoComplete="off"
        placeholder="City or street address"
        value={text}
        onChange={(event) => {
          setTyped(event.target.value)
          setOpen(true)
          setActive(0)
          if (value) onChange(null)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <ul
          id={`${id}-list`}
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-line bg-panel py-1 shadow-lg"
        >
          {places.map((place, index) => (
            <li
              key={place.label}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              className={`cursor-pointer px-3 py-2 ${index === active ? 'bg-wash' : ''}`}
              onMouseEnter={() => setActive(index)}
              // Runs before the input loses focus and closes the list.
              onMouseDown={(event) => {
                event.preventDefault()
                choose(place)
              }}
            >
              {place.label}
            </li>
          ))}
          {!places.length && (
            <li className="px-3 py-2 text-muted">
              {search.isError
                ? search.error.message
                : search.isSuccess
                  ? 'No US places found. Check the spelling or add a state.'
                  : 'Searching…'}
            </li>
          )}
        </ul>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
