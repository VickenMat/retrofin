/** Sign in to the disposable fictional Jellyfin viewer through the native form. */
export async function loginNativeFixture(page, origin) {
  if (!['http://127.0.0.1:5186','http://127.0.0.1:5188','http://127.0.0.1:5193','http://127.0.0.1:5194','http://127.0.0.1:5196'].includes(origin)) throw new Error('Use the isolated fictional Jellyfin fixture.');

  const home = page.locator('.homeSectionsContainer:visible');
  const username = page.locator('#txtManualName:visible');
  const manual = page.locator('.btnManual:visible');

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await page.goto(`${origin}/web/index.html`, {waitUntil: 'domcontentloaded'});
      await home.or(username).or(manual).first().waitFor({timeout: 18000});
      if (await home.isVisible()) return;

      // Jellyfin may open the form itself after the public-user list settles.
      await page.evaluate(() => {
        const visible = element => element.getClientRects().length > 0;
        if ([...document.querySelectorAll('#txtManualName')].some(visible)) return;
        [...document.querySelectorAll('.btnManual')].find(visible)?.click();
      });

      await username.waitFor({timeout: 8000});
      const password = page.locator('#txtManualPassword:visible');
      await password.waitFor({timeout: 8000});
      const submit = page.getByRole('button', {name: 'Sign In', exact: true}).filter({visible: true}).first();
      // The native autofocus can move between fields while Playwright types.
      // Fill both fixture fields and submit their existing form in one turn.
      await submit.evaluate(button => {
        const form = button.closest('form');
        const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        for (const [selector, value] of [['#txtManualName', 'fixture-viewer'], ['#txtManualPassword', 'fixture-password']]) {
          const field = form.querySelector(selector);
          setValue.call(field, value);
          field.dispatchEvent(new Event('input', {bubbles: true}));
        }
        button.click();
      });
      await home.waitFor({timeout: 13000});
      return;
    } catch (error) {
      if (attempt === 1) throw error;
    }
  }
}
