export const dark = matchMedia('(prefers-color-scheme: dark)').matches

export const ROLES = {
  f: ['Foundational', 'Most influential inside this map'],
  b: ['Bridges', 'Link several groups'],
  r: ['Recent and rising', 'From the last 3 years, cited quickly'],
} as const
