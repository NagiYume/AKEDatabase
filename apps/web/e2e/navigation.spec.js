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

test('uses one sidebar to switch menus without leaving the current page', async ({page}) => {
  await page.goto('/?plugin=weekly_tasks')
  const root = page.locator('#contentArea')
  await expect(root.locator('[data-misc-module="weekly_tasks"]')).toBeVisible()
  const menu = page.locator('#moduleListContainer')
  const activeMenu = menu.locator('.module-menu-slide:not([inert])')
  const switchMenu = page.locator('[data-module-menu-switch]')
  const protocolPass = activeMenu.locator('[data-id="protocol_pass_tasks"]')

  await switchMenu.click()
  await expect(menu).toHaveAttribute('data-module-menu', 'secondary')
  await expect(activeMenu.locator('[data-id="about"]')).toHaveCount(0)
  await expect(page).toHaveURL(/plugin=weekly_tasks/)
  await protocolPass.click()
  await expect(root.locator('[data-misc-module="protocol_pass_tasks"]')).toBeVisible()
  await expect(menu).toHaveAttribute('data-module-menu', 'secondary')

  await switchMenu.click()
  await expect(menu).toHaveAttribute('data-module-menu', 'primary')
  await expect(protocolPass).toHaveCount(0)
  await expect(page).toHaveURL(/plugin=protocol_pass_tasks/)
  await activeMenu.locator('[data-id="about"]').click()
  await expect(page.locator('#sponsorGrid')).toBeVisible()
})

test('switches menus during a drag and saves the position on drop', async ({page}) => {
  await page.goto('/?plugin=about')
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  const menu = page.locator('#moduleListContainer')
  const switchMenu = page.locator('[data-module-menu-switch]')
  const model = '[data-id="model-viewer"]'
  const card = '[data-id="businesscard"]'
  const weapon = '[data-id="v3_weapon"]'
  const character = '[data-id="v3_character"]'

  async function moveTo(locator, before = false) {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + (before ? 5 : box.height / 2))
  }

  await moveTo(menu.locator(character))
  await page.mouse.down()
  await moveTo(switchMenu)
  await expect(menu).toHaveAttribute('data-module-menu', 'secondary')
  await expect(switchMenu).toHaveAttribute('data-i18n-title', 'nav.moveToPrimary')
  await moveTo(menu.locator(model), true)
  await moveTo(switchMenu)
  await expect(menu).toHaveAttribute('data-module-menu', 'primary')
  await moveTo(menu.locator(weapon), true)
  await moveTo(switchMenu)
  await expect(menu).toHaveAttribute('data-module-menu', 'secondary')
  await moveTo(menu.locator(model), true)
  await page.mouse.up()
  await expect(menu.locator(character + ' + ' + model)).toBeVisible()

  await moveTo(menu.locator(model))
  await page.mouse.down()
  await moveTo(switchMenu)
  await expect(menu).toHaveAttribute('data-module-menu', 'primary')
  await moveTo(menu.locator(weapon), true)
  await page.mouse.up()
  await expect(menu.locator(model + ' + ' + weapon)).toBeVisible()

  await moveTo(menu.locator(weapon))
  await page.mouse.down()
  await moveTo(menu.locator(model), true)
  await page.mouse.up()
  await expect(menu.locator(weapon + ' + ' + model)).toBeVisible()
  await expect(page).toHaveURL(/plugin=about/)

  await page.reload()
  await expect(menu.locator(weapon + ' + ' + model)).toBeVisible()
  await switchMenu.click()
  await expect(menu.locator(character + ' + ' + card)).toBeVisible()
})
