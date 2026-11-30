import { expect, test } from '@playwright/test'

test.beforeEach(async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('akedata-data-base-url', location.origin)
    localStorage.setItem('akedata-keepUrlSync', 'true')
  })
  await page.route('**/public/TableCfg/*.json*', route => route.fulfill({json: {}}))
  await page.route('**/manifest.json', route => {
    if (new URL(route.request().url()).pathname !== '/manifest.json') return route.continue()
    return route.fulfill({json: {
      schemaVersion: 1,
      latest: 'test@1',
      versions: [{id:'test@1',gameVersion:'test',hotfixVersion:'1',tableCfgPath:'public/TableCfg'}]
    }})
  })
})

test('restores the mounted about page when returning from an empty inventory', async ({page}) => {
  await page.goto('/?plugin=about')
  const sponsors = page.locator('#sponsorGrid article')
  await expect(sponsors.first()).toBeVisible()
  await sponsors.first().evaluate(card => { card.dataset.visit = 'first' })
  await page.locator('.module-item[data-id="v3_item"]').click()
  await expect(page.locator('#v2itemList .ake-ui-state')).toBeVisible()
  await page.locator('.module-item[data-id="about"]').click()
  await expect(sponsors.first()).toHaveAttribute('data-visit', 'first')
  await expect(page).toHaveURL(/plugin=about/)
})

test('resolves the old inventory link and keeps private pages gated', async ({page}) => {
  await page.goto('/?plugin=v2_item')
  await expect(page.locator('#v2itemList')).toBeAttached()
  await expect(page).toHaveURL(/plugin=v3_item/)
  await page.goto('/?plugin=hidden-example')
  await expect(page.locator('.not-found-code')).toHaveText('404')
})

test('replaces the active misc component and returns to its selected entry', async ({page}) => {
  await page.goto('/?plugin=misc&id=weekly_tasks')
  const root = page.locator('#miscContent')
  await expect(root.locator('[data-misc-module="weekly_tasks"]')).toBeVisible()
  await page.locator('#miscModuleList [data-misc-id="protocol_pass_tasks"]').click()
  await expect(root.locator('[data-misc-module="protocol_pass_tasks"]')).toBeVisible()
  await expect(root.locator('[data-misc-module="weekly_tasks"]')).toHaveCount(0)
  await page.locator('.module-item[data-id="about"]').click()
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  await page.locator('.module-item[data-id="misc"]').click()
  await expect(root.locator('[data-misc-module="protocol_pass_tasks"]')).toBeVisible()
})
