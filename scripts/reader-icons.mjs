// Small, self-authored UI glyph set. No font, sibling project or network dependency.
const strokes={
  book:'M3 4.5h5.5c1.4 0 2.6.7 3.5 1.8.9-1.1 2.1-1.8 3.5-1.8H21V19h-5.5c-1.4 0-2.5.5-3.5 1.4-1-.9-2.1-1.4-3.5-1.4H3z M12 6.3v14',
  back:'M14.5 4.5 7 12l7.5 7.5', next:'m9.5 4.5 7.5 7.5-7.5 7.5',
  chevron:'m5 8.5 7 7 7-7', crop:'M7 2v14.5c0 .8.7 1.5 1.5 1.5H22 M2 6h14.5c.8 0 1.5.7 1.5 1.5V22',
  split:'M3 4h18v16H3z M14 4v16', x:'m6 6 12 12 M18 6 6 18',
  plane:'m3 10.5 17-7-5.5 17-4-6.5z M10.5 14 20 3.5'
}
export function icon(key){
  const d=Object.hasOwn(strokes,key)?strokes[key]:''
  return `<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`
}
