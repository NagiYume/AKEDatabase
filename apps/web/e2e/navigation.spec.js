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

async function mockItem(page) {
  await page.route('**/public/TableCfg/ItemTable.json*', route => route.fulfill({json: {
    sample: {name: {text: 'Sample'}, type: 1, rarity: 1}
  }}))
}

test('entry modes distinguish local selection from cross-module links and persist per layout', async ({page}) => {
  await mockItem(page)
  await page.setViewportSize({width: 1280, height: 800})
  await page.addInitScript(() => {
    window.openedLinks = []
    window.open = url => { window.openedLinks.push(new URL(url).search); return null }
  })
  await page.goto('/?plugin=akegf')
  const directory = page.locator('aside [data-pages]')
  await expect(directory.locator('[data-page="home"]')).toHaveAttribute('aria-current', 'true')
  await directory.evaluate(node => {
    node.dataset.original = 'yes'
    const links = document.createElement('div')
    for (const [plugin, id] of [['akegf', 'standard'], ['v3_item', 'sample']]) {
      const link = window.AKEUI.entryLink({plugin, id, label: id})
      link.id = 'entry-' + id
      links.append(link)
    }
    node.closest('.ake-ui-directory').querySelector('main').prepend(links)
  })
  const opened = () => page.evaluate(() => window.openedLinks)
  await page.locator('#entry-standard').click()
  await expect(directory.locator('[data-page="standard"]')).toHaveAttribute('aria-current', 'true')
  await expect(directory).toHaveAttribute('data-original', 'yes')
  await page.locator('#entry-sample').click()
  expect(await opened()).toEqual(['?plugin=v3_item&id=sample'])
  const select = page.locator('#modalOpenEntriesInNewTab')
  const close = page.locator('#settingsModal > header > button')
  await page.locator('#settingsButton').click()
  await expect(select).toHaveValue('cross-module')
  await expect(select.locator('option')).toHaveText(['从不在新标签页打开', '只有跨模块时在新标签页打开', '一直在新标签页打开'])
  await select.selectOption('always', {force: true})
  await page.setViewportSize({width: 390, height: 800})
  await expect(select).toHaveValue('cross-module')
  await select.selectOption('never', {force: true})
  await page.setViewportSize({width: 1280, height: 800})
  await expect(select).toHaveValue('always')
  await close.click()
  await directory.locator('[data-page="home"]').click()
  await page.locator('#entry-standard').click()
  expect(await opened()).toEqual(['?plugin=v3_item&id=sample', '?plugin=akegf&id=standard'])
  await expect(directory.locator('[data-page="home"]')).toHaveAttribute('aria-current', 'true')
  await page.setViewportSize({width: 390, height: 800})
  await expect(select).toHaveValue('never')
  await page.locator('#entry-sample').click()
  await expect(page.locator('#v2itemList')).toBeAttached()
  expect((await opened()).length).toBe(2)
})

test('returning from a deep link to the item overview keeps the mounted page', async ({page}) => {
  await mockItem(page)
  await page.goto('/?plugin=v3_item&id=sample')
  const root = page.locator('[data-ake-v3-module="item"]')
  await root.evaluate(node => { node.dataset.original = 'yes' })
  await root.locator('.ake-module-home').click()
  await expect(root.locator('[data-card-kind="overview"][data-ake-entry-id="sample"]')).toBeVisible()
  await expect(root).toHaveAttribute('data-original', 'yes')
  await expect(page).toHaveURL(/\?plugin=v3_item$/)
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

test('places and reorders a shortcut in Favorites and removes only the shortcut', async ({page}) => {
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
  await expect(menu.locator('.module-row:has([data-entry-shortcut]) + .module-row ' + character)).toHaveCount(1)
  await expect(standard).toBeVisible()

  await moveTo(shortcut)
  await page.mouse.down()
  await moveTo(menu.locator(weapon), 0.75)
  await expect(menu.locator(weapon)).toHaveAttribute('data-module-drop', 'after')
  await page.mouse.up()
  await expect(menu.locator('.module-row:has(' + weapon + ') + .module-row [data-entry-shortcut]')).toHaveCount(1)

  await page.reload()
  await expect(menu.locator('.module-row:has(' + weapon + ') + .module-row [data-entry-shortcut]')).toHaveCount(1)
  await expect(standard).toBeVisible()
  await standard.evaluate(node => { node.dataset.mountedBeforeShortcut = 'true' })
  await page.locator('#moduleListContainer [data-id="about"]').click()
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

test('reveals the active category and switches groups without leaving the page', async ({page}) => {
  await page.goto('/?plugin=weekly_tasks')
  const menu = page.locator('#moduleListContainer')
  const play = menu.locator('[data-menu-category="play"]')
  await expect(menu.locator('[aria-current="page"]')).toHaveAttribute('data-id', 'weekly_tasks')
  await expect(play).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.locator('#sidebar-category-play [data-id="v3_mission"]')).toHaveCount(0)
  await menu.locator('[data-menu-category="archive"]').click()
  await expect(menu.locator('#sidebar-category-archive [data-id]').first()).toHaveAttribute('data-id', 'v3_mission')
  await expect(menu.locator('.module-favorites [data-id]')).toHaveCount(6)
  await expect(menu.locator('.module-category')).toHaveCount(6)
  await menu.locator('[data-menu-category="industry"]').click()
  await expect(play).toHaveAttribute('aria-expanded', 'false')
  await expect(menu.locator('[data-id="recipe_flow_viewer"]')).toBeVisible()
  await expect(page).toHaveURL(/plugin=weekly_tasks/)
  await play.click()
  await menu.locator('[data-id="protocol_pass_tasks"]').click()
  await expect(page.locator('#contentArea > [data-ake-module="protocol_pass_tasks"]')).toBeVisible()
  await expect(play).toHaveAttribute('aria-expanded', 'true')
})

test('pins and reorders modules in Favorites and restores the order', async ({page}) => {
  await page.goto('/?plugin=about')
  const menu = page.locator('#moduleListContainer')
  const favorites = menu.locator('.module-favorites')
  const model = '[data-id="model-viewer"]'
  const weapon = '[data-id="v3_weapon"]'
  await menu.locator('[data-menu-category="tools"]').click()
  await menu.locator(model + ' + .module-pin').click()
  await expect(favorites.locator(model)).toBeVisible()
  await favorites.locator(model).dragTo(favorites.locator(weapon), {targetPosition: {x: 20, y: 5}})
  await expect(favorites.locator('[data-id]').nth(1)).toHaveAttribute('data-id', 'model-viewer')
  await page.reload()
  await expect(favorites.locator('[data-id]').nth(1)).toHaveAttribute('data-id', 'model-viewer')
  await favorites.locator(model + ' + .module-pin').click()
  await expect(menu.locator('#sidebar-category-tools ' + model)).toBeVisible()
  await expect(favorites.locator(model)).toHaveCount(0)
  await expect(page).toHaveURL(/plugin=about/)
})

test('drops modules in the content area to toggle Favorites', async ({page}) => {
  await page.goto('/?plugin=about')
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  const card = '[data-id="businesscard"]'
  const primary = page.locator('[data-module-menu-list="primary"]')
  const secondary = page.locator('[data-module-menu-list="secondary"]')
  const tools = page.locator('#moduleListContainer [data-menu-category="tools"]')
  const content = page.locator('[data-menu-content-drop]')
  const hint = page.locator('.menu-content-drop-hint[data-drag-kind="module"]')

  async function moveTo(locator) {
    await locator.scrollIntoViewIfNeeded()
    const box = await locator.boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  }

  await tools.click()
  await secondary.locator(card).hover()
  await page.mouse.down()
  await moveTo(content)
  await expect(content).toHaveAttribute('data-menu-drop-active', 'module')
  await expect(hint).toBeVisible()
  await page.mouse.up()
  await expect(secondary.locator(card)).toHaveCount(0)
  await expect(primary.locator(card)).toHaveCount(1)

  await primary.locator(card).hover()
  await page.mouse.down()
  await moveTo(content)
  await expect(content).toHaveAttribute('data-menu-drop-active', 'module')
  await page.mouse.up()
  await expect(primary.locator(card)).toHaveCount(0)
  await expect(secondary.locator(card)).toHaveCount(1)
  await expect(page).toHaveURL(/plugin=about/)
})

test('finds public Missions from the keyboard in the mobile menu and keeps private pages hidden', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844})
  await page.route('**/asset-sync-index.json*', route => route.fulfill({json: {
    schemaVersion: 2, revision: 'test', datasets: {json: {root: 'public/Json', files: {
      'MissionRuntimeAsset/e1m2.json': {size: 1, md5: '0'.repeat(32), meta: {
        missionName: {key:'mission'}, missionType: 0, missionImportance: 1, questCount: 1, objectiveCount: 1
      }}
    }}}
  }}))
  await page.goto('/?plugin=about')
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  await page.locator('#mobileMenuBtn').click()
  const menu = page.locator('#mobileMenuList')
  await expect(menu.locator('[data-menu-category="more"]')).toHaveAttribute('aria-expanded', 'true')
  await expect(menu.locator('[data-id="hidden-example"]')).toHaveCount(0)
  await menu.locator('[data-menu-category="archive"]').click()
  const first = menu.locator('#mobile-category-archive [data-id]').first()
  await expect(first).toHaveAttribute('data-id', 'v3_mission')
  const label = await first.locator('.module-name').innerText()
  const input = page.locator('#mobileModuleDialog .module-search input')
  await expect(input).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(input).toBeFocused()
  await input.fill(label)
  const hit = page.locator('#mobileModuleDialog .module-matches a[href="?plugin=v3_mission"]')
  await expect(hit).toBeVisible()
  await input.press('ArrowDown')
  await expect(hit).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/plugin=v3_mission/)
  await expect(page.locator('#missionDetail [data-video-page="3"] .mission-segment')).toBeVisible()
})

test('keeps explicit legacy pin choices and favorite ordering', async ({page}) => {
  await page.addInitScript(() => localStorage.setItem('akedata-moduleMenuLayout', JSON.stringify({
    pinned: [['businesscard', true], ['v3_weapon', false]],
    order: { primary: ['businesscard', 'v3_character', 'v3_buff', 'v3_skill'], secondary: ['v3_weapon'] }
  })))
  await page.goto('/?plugin=about')
  const favorites = page.locator('#moduleListContainer .module-favorites')
  await expect(favorites.locator('[data-id]').first()).toHaveAttribute('data-id', 'businesscard')
  await expect(favorites.locator('[data-id="v3_weapon"]')).toHaveCount(0)
  await page.locator('#moduleListContainer [data-menu-category="combat"]').click()
  await expect(page.locator('#sidebar-category-combat [data-id="v3_weapon"]')).toBeVisible()
  await expect(page.locator('#sidebar-category-combat [data-id]').nth(1)).toHaveAttribute('data-id', 'v3_buff')
})

test('uses the same categories in the mobile drawer', async ({page}) => {
  await page.setViewportSize({width: 390, height: 844})
  await page.goto('/?plugin=about')
  await expect(page.locator('#sponsorGrid')).toBeVisible()
  await page.locator('#mobileMenuBtn').click()
  const menu = page.locator('#mobileMenuList')
  await expect(menu.locator('.module-favorites [data-id]')).toHaveCount(6)
  await expect(menu.locator('[data-menu-category="more"]')).toHaveAttribute('aria-expanded', 'true')
  await menu.locator('[data-menu-category="play"]').click()
  await menu.locator('[data-id="weekly_tasks"]').click()
  await expect(page.locator('#mobileModuleDialog')).not.toHaveAttribute('data-open', 'true')
  await expect(page).toHaveURL(/plugin=weekly_tasks/)
  await page.locator('#mobileMenuBtn').click()
  await expect(menu.locator('[data-id="weekly_tasks"]')).toHaveAttribute('aria-current', 'page')
})
