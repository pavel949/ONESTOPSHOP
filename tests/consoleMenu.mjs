/** The console's section menu as a person uses it: the drawer on phones and tablets; on a wide screen the sidebar, then the tabs of the open group. */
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
      } else {
        // An operator's sidebar holds six groups, each named after its first section.
        const direct = page.locator(`aside [data-section="${id}"]`), tab = page.locator(`[data-console-tabs] [data-section="${id}"]`);
        const groups = page.locator('aside nav [data-section]');
        for (let i = 0; !(await direct.count()) && !(await tab.count()) && i < await groups.count(); i++) {
          await groups.nth(i).click();
          await page.waitForTimeout(100);
        }
        await (await direct.count() ? direct : tab).click();
      }
      await page.locator(`[data-console-section="${id}"]`).waitFor({ state: 'attached' });
    },
  };
}
