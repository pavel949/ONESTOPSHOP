// Capture before a card's navigation handler scrolls the next page to the top.
export function rememberHomeScroll({currentTarget}: {currentTarget: HTMLElement}) {
  const homeScroll: Record<string, number> = {}
  for (const rail of currentTarget.querySelectorAll<HTMLElement>('[data-home-rail]')) {
    homeScroll[rail.dataset.homeRail!] = rail.scrollLeft
  }
  history.replaceState({...history.state, returnY: window.scrollY, homeScroll}, '')
}

export function restoreHomeScroll(positions: Record<string, number>) {
  for (const rail of document.querySelectorAll<HTMLElement>('[data-home-rail]')) {
    const left = positions[rail.dataset.homeRail!]
    if (Number.isFinite(left)) rail.scrollTo({left, behavior: 'instant'})
  }
}
