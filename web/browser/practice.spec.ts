import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { openapi } from '../../supabase/functions/enterprise/contract.ts'

for (const width of [390, 980, 1440]) {
  test('Local practice and report tools ' + width, async ({ page }, info) => {
    const errors: string[] = []
    const outbound: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewportSize({ width, height: width === 980 ? 760 : 900 })
    await page.route('https://**/*', r => {
      const url = r.request().url()
      outbound.push(url)
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, GET, OPTIONS' }
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers })
      const json = url.includes('openapi.json') ? openapi() : url.includes('horizon') ? { history_latest_ledger: 10 } : { result: { status: 'healthy' } }
      return r.fulfill({ headers, json, status: url.includes('horizon-testnet') ? 503 : 200 })
    })
    const fits = async (name: string) => {
      await page.evaluate(() => document.fonts.ready)
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
      await page.screenshot({path:info.outputPath(name + '.png')})
    }
    const press = (name: string) => page.getByRole('button', {name,exact:true}).click()
    await page.goto('/enterprise.html')
    if (width === 390) await page.locator('#theme').click()
    await page.locator('a[href="./docs.html#workspace"]').click()
    await press('Link 900 TESTUSD')
    await expect(page.locator('.overview strong')).toHaveText(['1,000','100','900'])
    await press('Watch account')
    await press('Draft ticket')
    await expect(page.locator('.desk pre')).toContainText('"draft": true')
    await fits('workspace')
    await page.locator('nav a[href="#playground"]').click()
    await press('Change one stroop')
    await expect(page.locator('.sample pre')).toContainText('"invalid"')
    await press('Restore original')
    await expect(page.locator('.sample pre')).toContainText('"valid"')
    await fits('api')
    await page.locator('nav a[href="#delivery"]').click()
    await press('Deliver')
    await press('Retry')
    await press('Edit body')
    await press('Delay 6 min')
    await expect(page.locator('.logbook li')).toHaveCount(4)
    await expect(page.locator('.logbook .rejected')).toHaveCount(2)
    await fits('delivery')
    await page.locator('nav a[href="#proofs"]').click()
    await expect(page.locator('.proof')).toHaveCount(5)
    await fits('proofs')
    await page.locator('nav a[href="#status"]').click()
    expect(outbound).toEqual([])
    await press('Check now')
    await expect(page.locator('main .accepted')).toHaveCount(4)
    await expect(page.locator('main .rejected')).toContainText('Unconfirmed')
    await page.goto('/app.html#yieldblox')
    await press('Report')
    await expect(page.locator('.reconciled').first()).toContainText('accounted for')
    await page.locator('.scenario summary').click()
    await page.locator('.scenario button').first().click()
    await expect(page.locator('.scenario [role=status]')).toContainText('No added restriction')
    await page.locator('.scenario button').last().click()
    await expect(page.locator('.scenario [role=status]')).toContainText('outside the report')
    await fits('scenario')
    await page.locator('.masked summary').click()
    for (const suffix of ['TXT', 'PDF']) {
      const ready = page.waitForEvent('download')
      await press('Redacted ' + suffix)
      const download = await ready
      expect(download.suggestedFilename()).toBe('stroopline-summary.' + suffix.toLowerCase())
      const bytes = await readFile(await download.path())
      if (suffix === 'TXT') expect(bytes.toString()).not.toMatch(/[a-f0-9]{64}|[GC][A-Z2-7]{55}|https?:/)
      else expect(bytes.subarray(0,5).toString()).toBe('%PDF-')
    }
    expect(errors).toEqual([])
  })
}
