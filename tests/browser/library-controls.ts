import { expect, type Page } from '@playwright/test';

export async function libraryPanel(page:Page, key:'sort'|'filters'|'view'|'more') {
  await page.locator(`[data-library-panel="${key}"]`).click();
  const panel=page.locator(`[data-current-panel="${key}"][open]`);
  await expect(panel).toBeVisible();
  return panel;
}

export async function setGroup(page:Page,group:string) {
  const panel=await libraryPanel(page,'view');
  await panel.locator('[data-library-group]').selectOption(group);
  await panel.locator('[data-close-library]').click();
}
