/** The console's section menu as a person uses it: the drawer on phones and tablets, the sidebar on a wide screen. */
export function consoleMenu(page) {
  const current = page.locator('[data-console-section]');
  const option = id => page.locator(`[data-console-drawer] [data-section="${id}"]`);
  return {
    current,
    option,
    waitFor: () => current.waitFor({ state: 'attached' }),
    inputValue: () => current.getAttribute('data-console-section'),
    sections: () => page.locator('[data-console-drawer] [data-section]').evaluateAll(list => list.map(b => b.dataset.section)),
    waitForValue: id => page.locator(`[data-console-section="${id}"]`).waitFor({ state: 'attached' }),
    async selectOption(id) {
      await option(id).waitFor({ state: 'attached' });
      if (await current.isVisible()) {
        await current.click();
        await option(id).click();
      } else await page.locator(`aside [data-section="${id}"]`).click();
      await page.locator(`[data-console-section="${id}"]`).waitFor({ state: 'attached' });
    },
  };
}
