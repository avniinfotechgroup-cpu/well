export const WELL_TYPE_OPTIONS = [
  { value: 'stepwell', label: 'Step Well' },
  { value: 'dug', label: 'Dug Well' },
  { value: 'ring-well', label: 'Ring Well' },
  { value: 'open-well', label: 'Open Well' },
  { value: 'artesian', label: 'Artesian Well' },
]

export const WELL_TYPE_VALUES = WELL_TYPE_OPTIONS.map((option) => option.value)

export const getWellTypeLabel = (value) => {
  const option = WELL_TYPE_OPTIONS.find((item) => item.value === value)
  return option?.label || ''
}
