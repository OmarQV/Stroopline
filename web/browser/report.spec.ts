import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'

for (const [width, height] of [[390, 844], [980, 760], [1440, 900]] as const) {
  test(`compiled site and report at ${width}px`, async ({ page }, info) => {
    const errors: string[] = []
    page.on('pageerror', e => errors.push(e.message))
    await page.setViewportSize({ width, height })
    await page.route('**/*', route => route.request().url().startsWith('http://127.0.0.1:') ?
      route.continue() : route.abort())
    await page.goto('/')
    await expect(page.locator('input[name=transactions]').first()).toBeVisible()
    const registry = page.locator('footer .registry-links')
    await expect(registry).toContainText('Lab contract')
    const name = 'unverified/stroopline-case-registry'
    await expect(registry.locator('a').first()).toHaveAttribute('href', 'https://testnet.rgstry.xyz/contracts/' + name)
    await expect(registry.getByText('WASM v0.1.0')).toHaveAttribute('href', 'https://testnet.rgstry.xyz/wasms/' + name + '/v/0.1.0')
    await expect(registry.getByText('Stellar Expert', { exact: true })).toHaveAttribute('href', 'https://stellar.expert/explorer/testnet/contract/CCSDWH3W3MTCSAKMIP6XRI4RIQTKQCAQM7UGKT5P5YBI2JAI7DZCPTWC')
    const verified = 'https://stellar.expert/explorer/testnet/contract/CAZAMEW3VX3IZUFI2FHWR2QV2RYEVLPBV64KIRS2T7EGYGCUUFPSA7MM'
    const builds = registry.locator('.parallel-builds')
    await expect(builds.getByText('Verified source · Stellar Expert')).toHaveAttribute('href', verified)
    expect(await registry.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await registry.screenshot({ path: info.outputPath('registry-en.png') })
    await page.locator('#theme').click()
    await page.locator('[data-lang=es]').click()
    await expect(registry).toContainText('Contrato del laboratorio')
    await expect(builds.getByText('Código verificado · Stellar Expert')).toHaveAttribute('href', verified)
    await expect(registry.getByText('Versión reproducible · SEP-58')).toHaveAttribute('href', 'https://testnet.rgstry.xyz/wasms/unverified/stroopline-case-registry-sep58/v/0.1.0')
    expect(await registry.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await registry.screenshot({ path: info.outputPath('registry-es.png') })
    await page.locator('[data-lang=en]').click()
    await page.goto('/lab.html')
    await expect(page.locator('#run')).toBeEnabled()
    await expect(page.locator('#steps li')).toHaveCount(10)
    await page.goto('/app.html#yieldblox')
    await expect(page.locator('.graph').first()).toBeVisible()
    await page.locator('[data-lang=es]').click()
    await page.getByRole('button', { name: 'Informe', exact: true }).click()
    await expect(page.locator('.chronology')).toContainText('Cronología')
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width + 1)
    await page.screenshot({ path: info.outputPath('informe.png') })
    if (width === 1440) {
      for (const [button, suffix] of [['Descargar PDF', 'pdf'], ['HTML', 'html'], ['Expediente portátil', 'recovery.json']] as const) {
        const ready = page.waitForEvent('download', { timeout: 15000 })
        await page.getByRole('button', { name: button, exact: true }).click()
        const download = await ready
        const path = info.outputPath('report.' + suffix)
        await download.saveAs(path)
        const data = await readFile(path)
        if (suffix === 'pdf') expect(data.subarray(0, 5).toString()).toEqual('%PDF-')
        if (suffix === 'html') expect(data.toString()).toContain('Cronología')
        if (suffix === 'recovery.json') {
          await page.goto('/app.html#check')
          await page.locator('#check input').setInputFiles(path)
          await expect(page.locator('.chronology')).toBeVisible()
        }
      }
    }
    await page.goto('/app.html#check')
    await page.locator('#demo-proof button').click()
    await expect(page.locator('#demo-proof')).toContainText('Firma inválida')
    expect(errors).toEqual([])
  })
}

test('testnet lab and a recovery on a second device', async ({ page, browser, baseURL }, info) => {
  test.skip(process.env.LIVE_TESTNET !== '1', 'Requires disposable testnet accounts')
  test.setTimeout(300_000)
  await page.goto('/lab.html')
  await page.locator('#run').click()
  await expect(page.locator('#result a[href*="mine"]')).toBeVisible({ timeout: 230_000 })
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Recovery bundle' }).click()
  const path = info.outputPath('lab.recovery.json')
  await (await download).saveAs(path)
  const other = await browser.newPage({ baseURL, locale: 'en-US', reducedMotion: 'reduce' })
  await other.goto('/app.html#check')
  await other.locator('#check input').setInputFiles(path)
  await expect(other.locator('.briefing')).toContainText('Responder matches issuer', { timeout: 30000 })
  await expect(other.locator('#start [name=network]')).toHaveValue('testnet')
  await expect(other.locator('.recovery')).toContainText('900 TESTUSD returned')
  await expect(other.locator('.recovery')).toContainText('100 TESTUSD')
  await expect(other.locator('.chronology')).toContainText('SAC freeze confirmation')
  await expect(other.locator('.briefing')).toContainText('A freeze was later confirmed')
  await other.getByRole('button', { name: 'Check current CAP-77 sources' }).click()
  await expect(other.locator('.sources')).toContainText('Only one source', { timeout: 12000 })
  const pdf = other.waitForEvent('download')
  await other.getByRole('button', { name: 'Download PDF' }).click()
  await (await pdf).saveAs(info.outputPath('recovery.pdf'))
  await other.locator('.recovery').first().scrollIntoViewIfNeeded()
  await other.screenshot({ path: info.outputPath('reopened.png') })
  await other.locator('[data-lang=es]').click()
  await expect(other.locator('.recovery')).toContainText('900 TESTUSD devueltos', { timeout: 30000 })
  await expect(other.locator('.briefing')).toContainText('Después se confirmó el congelamiento')
  const esPdf = other.waitForEvent('download')
  await other.getByRole('button', { name: 'Descargar PDF' }).click()
  await (await esPdf).saveAs(info.outputPath('recuperacion.pdf'))
  await other.close()
})
