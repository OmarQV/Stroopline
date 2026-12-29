import { test, expect } from '@playwright/test'
for (const width of [390, 980, 1440]) {
  test('Enterprise portal ' + width, async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.setViewportSize({ width, height: width === 980 ? 760 : 900 })
    const fits = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
      ).toBeLessThanOrEqual(1)
    await page.route('https://**/*', async (route) => {
      const path = new URL(route.request().url()).pathname
      const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization,content-type',
        'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
      }
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
      const json = path.endsWith('/token')
        ? { access_token: 'demo', expires_in: 3600 }
        : path.endsWith('/usage')
          ? { name: 'Demo', role: 'owner', used: 2, limit: 10000 }
          : path.endsWith('/webhooks')
            ? { configured: false }
            : []
      return route.fulfill({ json, headers })
    })
    await page.goto('/docs.html')
    await expect(page.locator('h1')).toContainText('Stroopline')
    await page.evaluate(() => document.fonts.ready)
    await fits()
    await page.screenshot({ path: info.outputPath('docs.png') })
    await page.locator('#language').click()
    await expect(page.locator('h1')).toContainText('Integra')
    await page.locator('#theme').click()
    await page.locator('#search').fill('trace')
    await page.locator('#search').press('Enter')
    await expect(page.locator('select')).toHaveValue('POST/trace')
    await expect(page.locator('main pre').first()).toContainText('/v1/trace')
    await fits()
    await page.screenshot({ path: info.outputPath('api.png') })
    await page.locator('nav [href="#telegram"]').click()
    await expect(page.locator('.phone')).toBeVisible()
    await page.locator('.phone').screenshot({ path: info.outputPath('telegram.png') })
    await fits()
    await page.goto('/enterprise.html')
    await page.screenshot({ path: info.outputPath('login.png') })
    await fits()
    await page.locator('[type=email]').fill('demo@example.invalid')
    await page.locator('[type=password]').fill('demo')
    await page.locator('form button').click()
    await expect(page.locator('h1')).toHaveText('Expedientes')
    await expect(page.locator('main')).toContainText('Aún no')
    await fits()
    await page.screenshot({ path: info.outputPath('console.png') })
    for (const name of ['watch', 'events', 'keys', 'audit', 'webhooks']) {
      await page.locator('nav a[href="#' + name + '"]').click()
      await expect(page.locator('nav [aria-current]')).toHaveAttribute('href', '#' + name)
      await fits()
    }
    await page.locator('#logout').click()
    await expect(page.locator('form')).toBeVisible()
    await page.goto('/#plans')
    await expect(page.locator('.access a[href="./enterprise.html"]')).toBeVisible()
    await page.locator('.access').screenshot({ path: info.outputPath('plans.png') })
    await fits()
    expect(errors).toEqual([])
  })
}
