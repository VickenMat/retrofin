import { expect, type Page } from '@playwright/test';

export async function libraryPanel(page:Page, key:'sort'|'filters'|'more') {
  await page.locator(`[data-library-panel="${key}"]`).click();
  const panel=page.locator(`[data-current-panel="${key}"][open]`);
  await expect(panel).toBeVisible();
  return panel;
}

export async function setGroup(page:Page,group:string) {
  const panel=await libraryPanel(page,'more');
  await panel.locator('[data-library-group]').selectOption(group);
  await panel.locator('[data-close-library]').click();
}
