/** Sign in to the disposable fictional Jellyfin viewer through the native form. */
export async function loginNativeFixture(page, origin) {
  if (!['http://127.0.0.1:5186','http://127.0.0.1:5188','http://127.0.0.1:5193','http://127.0.0.1:5194'].includes(origin)) throw new Error('Use the isolated fictional Jellyfin fixture.');

  const home = page.locator('.homeSectionsContainer:visible');
  const username = page.locator('#txtManualName:visible');
  const manual = page.locator('.btnManual:visible');

  for (let attempt = 0; attempt < 2; attempt++) {
    await page.goto(`${origin}/web/index.html`, {waitUntil: 'domcontentloaded'});
    await home.or(username).or(manual).first().waitFor({timeout: 18000});
    if (await home.isVisible()) return;

    // Jellyfin may open the manual form itself after the public-user list settles.
    // Inspect and click the alternate native control in one browser turn.
    await page.evaluate(() => {
      const visible = element => element.getClientRects().length > 0;
      if ([...document.querySelectorAll('#txtManualName')].some(visible)) return;
      [...document.querySelectorAll('.btnManual')].find(visible)?.click();
    });

    try {
      await username.fill('fixture-viewer', {timeout: 8000});
      const password = page.locator('#txtManualPassword:visible');
      await password.fill('fixture-password');
      await page.getByRole('button', {name: 'Sign In', exact: true}).filter({visible: true}).first().click();
      await home.waitFor({timeout: 13000});
      return;
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
}
