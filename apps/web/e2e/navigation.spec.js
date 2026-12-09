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

test('places and reorders a shortcut in the primary menu and removes only the shortcut', async ({page}) => {
  await page.goto('/?plugin=akegf')
  const standard = page.locator('aside [data-pages] [data-page="standard"]')
  const menu = page.locator('[data-module-menu-list="primary"]')
  const shortcut = menu.locator('[data-entry-shortcut]')
  const character = '[data-id="v3_character"]'
  const weapon = '[data-id="v3_weapon"]'

  async function moveTo(locator, fraction = 0.5) {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * fraction)
  }

  await moveTo(standard)
  await page.mouse.down()
  await moveTo(menu.locator(character), 0.25)
  await expect(menu.locator(character)).toHaveAttribute('data-module-drop', 'before')
  await page.mouse.up()
  await expect(shortcut).toHaveAttribute('href', '?plugin=akegf&id=standard')
  await expect(menu.locator('[data-entry-shortcut] + ' + character)).toHaveCount(1)
  await expect(standard).toBeVisible()

  await moveTo(shortcut)
  await page.mouse.down()
  await moveTo(menu.locator(weapon), 0.75)
  await expect(menu.locator(weapon)).toHaveAttribute('data-module-drop', 'after')
  await page.mouse.up()
  await expect(menu.locator(weapon + ' + [data-entry-shortcut]')).toHaveCount(1)

  await page.reload()
  await expect(menu.locator(weapon + ' + [data-entry-shortcut]')).toHaveCount(1)
  await expect(standard).toBeVisible()
  await standard.evaluate(node => { node.dataset.mountedBeforeShortcut = 'true' })
  await menu.locator('[data-id="about"]').click()
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  await shortcut.click()
  await expect(page).toHaveURL(/plugin=akegf&id=standard$/)
  await expect(standard).toHaveAttribute('aria-current', 'true')
  await expect(standard).toHaveAttribute('data-mounted-before-shortcut', 'true')

  await moveTo(shortcut)
  await page.mouse.down()
  await moveTo(page.locator('.main-content'))
  await expect(page.locator('.menu-content-drop-hint[data-drag-kind="shortcut"].is-target')).toBeVisible()
  await page.mouse.up()
  await expect(shortcut).toHaveCount(0)
  await expect(standard).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(/plugin=akegf&id=standard$/)
})

test('uses one sidebar to switch menus without leaving the current page', async ({page}) => {
  await page.goto('/?plugin=weekly_tasks')
  const root = page.locator('#contentArea')
  await expect(root.locator(':scope > [data-ake-module="weekly_tasks"]')).toBeVisible()
  const menu = page.locator('#moduleListContainer')
  const activeMenu = menu.locator('.module-menu-slide:not([inert])')
  const switchMenu = page.locator('[data-module-menu-switch]')
  const protocolPass = activeMenu.locator('[data-id="protocol_pass_tasks"]')

  await switchMenu.click()
  await expect(menu).toHaveAttribute('data-module-menu', 'secondary')
  await expect(activeMenu.locator('[data-id="about"]')).toHaveCount(0)
  await expect(page).toHaveURL(/plugin=weekly_tasks/)
  await protocolPass.click()
  await expect(root.locator(':scope > [data-ake-module="protocol_pass_tasks"]')).toBeVisible()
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

test('drops modules in the content area to move them to the opposite menu', async ({page}) => {
  await page.goto('/?plugin=about')
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  const card = '[data-id="businesscard"]'
  const primary = page.locator('[data-module-menu-list="primary"]')
  const secondary = page.locator('[data-module-menu-list="secondary"]')
  const switchMenu = page.locator('[data-module-menu-switch]')
  const content = page.locator('[data-menu-content-drop]')
  const hint = page.locator('.menu-content-drop-hint[data-drag-kind="module"]')

  async function moveTo(locator) {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }

  await switchMenu.click()
  await secondary.locator(card).hover()
  await page.mouse.down()
  await moveTo(content)
  await expect(content).toHaveAttribute('data-menu-drop-active', 'module')
  await expect(hint).toBeVisible()
  await page.mouse.up()
  await expect(secondary.locator(card)).toHaveCount(0)
  await expect(primary.locator(card)).toHaveCount(1)

  await switchMenu.click()
  await primary.locator(card).hover()
  await page.mouse.down()
  await moveTo(content)
  await expect(content).toHaveAttribute('data-menu-drop-active', 'module')
  await page.mouse.up()
  await expect(primary.locator(card)).toHaveCount(0)
  await expect(secondary.locator(card)).toHaveCount(1)
  await expect(page).toHaveURL(/plugin=about/)
})
