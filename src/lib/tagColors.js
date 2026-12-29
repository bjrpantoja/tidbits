// The colors a tag can have. The names are stored, and firestore.rules lists them too; the actual
// shades for each theme are in main.css.
export const TAG_COLORS = [
  { value: 'rose', label: 'Rose' },
  { value: 'amber', label: 'Amber' },
  { value: 'green', label: 'Green' },
  { value: 'blue', label: 'Blue' },
  { value: 'violet', label: 'Violet' },
]

export const isTagColor = (value) => TAG_COLORS.some((color) => color.value === value)
