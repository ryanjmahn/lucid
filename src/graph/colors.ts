// Categorical slots from the validated reference palette (dark steps checked against our #0b0b0c page).
// Groups also carry on-map labels and a legend, so color is never the only cue past the first few hues.
const LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
const DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
const GRAY = { light: '#a1a1aa', dark: '#71717a' }

/** Color for a cluster id; "Other" (-1) and unclustered papers are gray. Fixed by id, never by rank on screen. */
export function clusterColor(cl: number | undefined, dark: boolean): string {
  const slots = dark ? DARK : LIGHT
  return cl !== undefined && cl >= 0 && cl < slots.length ? slots[cl] : dark ? GRAY.dark : GRAY.light
}
