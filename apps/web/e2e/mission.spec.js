import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { questFlow } from '../src/runtime/mission-flow.js'

import { indexRecording, dialogueSequence, dialogueFragments, sceneMarker } from '../src/runtime/mission-recording.js'
import { snsGroup } from '../src/runtime/mission-messages.js'
import { missionVoiceIndex, resolveMissionVoice } from '../src/runtime/mission-voice.js'

const transcript = JSON.parse(readFileSync('apps/web/src/runtime/mission-transcript.json', 'utf8'))
const reference = JSON.parse(readFileSync('apps/web/src/runtime/mission-video.json', 'utf8'))
const modules = JSON.parse(readFileSync('apps/web/public/plugin/manifest.json', 'utf8'))

test('Missions leads Missions & Archives by default and stays in the category', () => {
  const archive = modules.filter(item => item.category === 'archive' && !item.hidden && !item.disabled)
    .sort((a, b) => a.priority - b.priority)
  expect(archive[0]).toMatchObject({id:'v3_mission', page:'MissionPage'})
  expect(archive[0].favoriteOrder).toBeUndefined()
  expect(archive[0].token).toBeFalsy()
})

test('story segments switch in place and request the mission and meta together', async ({page}) => {
  await page.addInitScript(() => {
    localStorage.setItem('akedata-entryOpenMode', 'always')
    localStorage.setItem('akedata-entryOpenMode-mobile', 'always')
    localStorage.setItem('akedata-data-base-url', location.origin)
    localStorage.setItem('akedata-keepUrlSync', 'true')
  })
  await page.route('**/manifest.json', route => {
    if (new URL(route.request().url()).pathname !== '/manifest.json') return route.continue()
    return route.fulfill({json: {schemaVersion: 1, latest: 'test@1',
      versions: [{id:'test@1', gameVersion:'test', hotfixVersion:'1', tableCfgPath:'public/TableCfg'}]}})
  })
  await page.route('**/public/TableCfg/*.json*', route => route.fulfill({json: {}}))
  await page.route('**/public/Json/GameplayConfig/*.json*', route => route.fulfill({json: {}}))
  const files = {}
  const record = {size: 1, md5: '0'.repeat(32)}
  for (const id of ['e1m5', 'e1m6', 'e1m7']) {
    files[`MissionRuntimeAsset/${id}.json`] = {...record, meta: {
      missionName: {key: id}, missionType: 0, missionImportance: 1, questCount: 0, objectiveCount: 0
    }}
  }
  files['MissionRuntimeAsset/e1m6_meta.json'] = record
  await page.route('**/asset-sync-index.json*', route => route.fulfill({json: {
    schemaVersion: 2, revision: 'test', datasets: {json: {root: 'public/Json', files}}
  }}))
  let release
  const pending = new Promise(resolve => { release = resolve })
  const requested = new Set()
  await page.route('**/public/Json/MissionRuntimeAsset/*.json*', async route => {
    const id = new URL(route.request().url()).pathname.split('/').pop().replace(/\.json$/, '')
    requested.add(id)
    if (id === 'e1m6') await pending
    await route.fulfill({json: {missionId: id, questDic: {}, mainPathQuests: []}})
  })
  await page.goto('/?plugin=v3_mission')
  const root = page.locator('#missionModule')
  const segment = id => root.locator(`#missionDetail .mission-segment[data-ake-entry-id="${id}"]`)
  await root.evaluate(el => { el.dataset.original = 'true' })
  await segment('e1m5').click()
  await expect(root.locator('#missionPanel')).toBeAttached()
  try {
    await segment('e1m6').click()
    await expect.poll(() => requested.has('e1m6') && requested.has('e1m6_meta')).toBe(true)
    await expect(segment('e1m6')).toHaveAttribute('aria-current', 'step')
    await segment('e1m7').click()
    await expect(root.locator('#missionPanel')).toBeAttached()
  } finally {
    release()
  }
  await page.waitForFunction(() => window.__akeMission.state.rowsById.get('e1m6').mission)
  await expect(root).toHaveAttribute('data-original', 'true')
  await expect(segment('e1m7')).toHaveAttribute('aria-current', 'step')
  await expect(page).toHaveURL(/plugin=v3_mission&id=e1m7$/)
})

test('the BV1shzFBzESw snapshot preserves the recording order and distinct missions', async ({page}) => {
  const ids = reference.parts.flatMap(part => part.ids)
  expect(reference.bvid).toBe('BV1shzFBzESw')
  expect(reference.parts.map(part => part.page)).toEqual(Array.from({length:94}, (_, i) => i + 1))
  expect(new Set(reference.parts.map(part => part.cid)).size).toBe(94)
  expect(ids).toHaveLength(251)
  expect(new Set(ids).size).toBe(ids.length)
  const parts = reference.parts.map(part => ({...part, rows:part.ids.map(id => ({id}))}))
  const positions = new Map(ids.map(id => [id, {runs:[]}]))
  const byGroup = indexRecording(parts, positions, transcript)
  expect(parts[31].ids).toEqual(['sm1l1m7', 'sm1l1m9', 'sm1l1m8', 'sm1l1m10'])
  expect(parts[86].ids.slice(-2)).toEqual(['gm02m27d6', 'gm02m27d4'])
  const missing = []
  for (const part of parts) {
    const sequence = part.ids.map(id => part.markers.get(id)).filter(Number.isFinite)
    expect(sequence).toEqual([...sequence].sort((a,b) => a-b))
    missing.push(...part.ids.filter(id => !part.markers.has(id)))
    const times = part.runs.flatMap(run => run.events.map(event => event.seconds))
    expect(times.length).toBeGreaterThan(0)
    expect(times.every((value, i) => value >= 0 && value <= part.duration && (!i || value >= times[i-1]))).toBeTruthy()
    expect(part.runs.every(run => positions.has(run.owner))).toBeTruthy()
    for (const groups of Object.values(part.inserts || {})) {
      expect(groups.every(id => part.runs.some(run => run.id === id && run.insert))).toBe(true)
    }
  }
  expect(missing).toEqual(['e9m7'])
  expect(sceneMarker(parts[12], 'e9m7')).toMatchObject({label:'unverified'})
  expect(sceneMarker(parts[86], 'gm02m27d4')).toEqual({label:'inferredScene',seconds:608})
  expect(byGroup.get('dlg_e6m1_9')[0].owner).toBe('e6m1d5')
  expect(byGroup.get('dlg_sm2l9m1_21')[0].owner).toBe('sm2l9m3')
  expect(byGroup.get('dlg_e10m4_21')[0].owner).toBe('e10m1')
  expect(byGroup.get('sns_f1m29d1_2')[0]).toMatchObject({owner:'f1m29d1',page:83})
  const approach = byGroup.get('radio_e1m2_2')[0]
  expect(approach).toMatchObject({page:3, owner:'e1m2', readingQuest:'e1m2_q#12'})
  expect(approach.events.map(row => row.seconds)).toEqual([1174,1178,1184,1192])
  expect(byGroup.get('radio_e1m2_3')[0].readingQuest).toBeUndefined()
  const windowScene = byGroup.get('dlg_e6m1_9')[0].events
  expect(windowScene.map(event => event.id?.slice(-3) || 'options')).toEqual([
    '011','012','010','013','options','019','006','015','016','020','021','022','023','017','018'
  ])
  expect(windowScene[3].seconds).toBe(5792)
  expect(windowScene[4].options).toEqual(['option_dlg_e6m1_9_1_001','option_dlg_e6m1_9_1_002'])
  const diary = byGroup.get('dlg_c40m2_36').flatMap(run => run.events)
  expect(diary.map(event => event.id?.slice(-3) || event.options[0].slice(-5))).toEqual([
    '012','013','5_001','002','1_001','004','014','2_001','007','015','3_001','011','016','4_001'
  ])
  const readings = parts[2].runs.flatMap(run => run.events).filter(event => event.contentId)
  expect(readings.slice(0,3).map(event => event.contentId)).toEqual(['text_e1m3_2','text_e1m3_3','text_e1m3_1'])
  const gap = parts[64].runs.flatMap(run => run.events).find(event => event.gap)
  expect(gap).toEqual({seconds:38, gap:true})
  expect(dialogueSequence({}, [{page:65,events:[gap]}]).ordered).toEqual([{page:65,seconds:38,gap:true}])
  const split = byGroup.get('dlg_e0m2_5')
  expect(split.map(run => run.page)).toEqual([2,3])
  expect(split[0].events.at(-1).id).toBe('dlg_e0m2_5_020')
  expect(split[1].events[0].id).toBe('dlg_e0m2_5_021')
  await page.route('**/mission-fixture', route => route.fulfill({contentType:'text/html', body:'<!doctype html>'}))
  await page.goto('/mission-fixture')
  const result = await page.evaluate(async ids => {
    const {storyIndex, cuePositions} = await import('/src/runtime/mission-story.js')
    const rows = ids.slice(1).reverse().map(id => ({id, name:'same name'}))
    rows.unshift({id:'new-mission'})
    const {ordered, missing, byGroup} = storyIndex(new Map(rows.map(row => [row.id, row])))
    const placements = cuePositions([
      {id:'after', stepOrder:1, cue:{seconds:40}},
      {id:'before', stepOrder:Infinity, cue:{seconds:16}},
      {id:'start', stepOrder:0, cue:{seconds:32}}
    ], 2)
    const steps = new Map([['e1m2_q#12',{index:2}], ['e1m2_q#13',{index:4}], ['e1m2_q#3',{index:5}]])
    const [approach, help, rescue] = ['radio_e1m2_2','radio_e1m2_3','dlg_e1m2_1'].map(id =>
      ({id, stepOrder:Infinity, cue:byGroup.get(id)[0]}))
    help.scriptQuest = 'e1m2_q#3'
    rescue.stepOrder = 5
    const story = cuePositions([rescue, approach, help], 6, steps)
    const missingStep = cuePositions([approach, rescue], 6, new Map())
    const bound = cuePositions([{...approach, stepOrder:1}], 6, steps)
    const opening = cuePositions([
      {id:'intro', stepOrder:Infinity, focusOpening:true, cue:{seconds:1}},
      {id:'later', stepOrder:4, cue:{seconds:2}}
    ], 6, steps)
    return {order:ordered.map(r=>r.id), missing, count:rows.length, moved:[...placements],
      valley:[story.get(approach.id), story.get(help.id), story.has(rescue.id)],
      fallback:missingStep.get(approach.id), direct:bound.has(approach.id), opening:opening.get('intro')}
  }, ids)
  expect(result.order).toEqual(ids.slice(1))
  expect(result.missing).toEqual([{page:1,id:ids[0]}])
  expect(result.count).toBe(ids.length)
  expect(result.moved).toEqual([['before',-0.5]])
  expect(result.valley).toEqual([2,5,false])
  expect(result.fallback).toBe(4.5)
  expect(result.direct).toBe(false)
  expect(result.opening).toBe(-0.5)
})

test('cursor focus belongs to one menu visit and never implies a chosen branch', () => {
  const parts = reference.parts.map(part => ({...part, rows:[]}))
  const groups = indexRecording(parts, new Map(), transcript)
  const visits = groups.get('dlg_a1m10_2')
  const options = Object.fromEntries(visits[0].events[1].options.map(id => [id, {}]))
  const menus = dialogueSequence({kind:'dialog'}, visits, options).ordered.filter(row => row.options)
  expect(menus.map(row => [row.seconds, row.focusedId])).toEqual([
    [39,'option_dlg_a1m10_2_1_002'], [123.5,'option_dlg_a1m10_2_1_001']
  ])
  expect(menus.every(row => !row.selectedId)).toBe(true)
  expect(groups.get('dlg_a1m10_5')[0].events.at(-1).focusedId).toBe('option_dlg_a1m10_2_1_003')
  expect(groups.get('dlg_e6m1_10')[0].events.find(row => row.seconds === 5668).focusedId).toBe('option_dlg_e6m1_10_3_002')
  expect(dialogueSequence({kind:'dialog'}, visits, {}).ordered.every(row => !row.focusedId)).toBe(true)
})

test('independent routes remain contiguous and a recorded opening never bypasses prerequisites', () => {
  const mission = {
    mainPathQuests:['a','b','c','d','end'],
    questDic:{
      root:{}, a:{prevQuestIdList:['root']}, c:{prevQuestIdList:['root']},
      b:{prevQuestIdList:['a']}, d:{prevQuestIdList:['c']}, end:{prevQuestIdList:['b','d']}
    }
  }
  const flow = questFlow(mission, 'd')
  expect(flow.ordered.map(step=>step.id)).toEqual(['root','a','b','c','d','end'])
  expect(flow.byId.get('root').next).toEqual(['a','c'])
  expect(flow.byId.get('a').parallel).toBeTruthy()
  expect(flow.byId.get('end').previous).toEqual(['b','d'])
  expect(questFlow({questDic:{a:{}, b:{}}}, 'b').ordered[0].id).toBe('b')
})


test('mission search works by default and still respects the hidden flag on a private entry', async ({page}) => {
  await page.route('**/mission-fixture', route => route.fulfill({contentType:'text/html', body:'<!doctype html>'}))
  await page.goto('/mission-fixture')
  const result = await page.evaluate(async mission => {
    const {default: initialize} = await import('/src/runtime/search-data.js')
    let showHidden = false
    window.akeI18n = {getLanguageInfo: () => ({table: 'CN'})}
    window.akeData = {getModules: () => [mission], isTokenUnlocked: () => true, getConfig: () => ({showHidden})}
    window.AKESearchIndex = {v3_mission: {tables:['TextTable']}}
    const texts = {shared: {id:'1', text:'office'}, objective_e9m2_11_001: {id:'2', text:'talk'}}
    window.AKEV3 = {table: async () => texts, text: value => value?.text || ''}
    window.akeAssetIndex = {listJsonFiles: async () => ['e9m1','e9m5','e9m9'].map(id => ({id, missionName:{key:'shared'}}))}
    const refs = JSON.stringify({1: [['TextTable','shared']], 2: [['TextTable','objective_e9m2_11_001']]})
    const maps = {localized:{1:'office',2:'office talk'},chinese:{}}
    window.AKEV3.preloadTextTable = async () => maps
    window.akeDataSource = {getState:()=>({baseUrl:location.origin})}
    window.akeAssetIndex.ready = {searchData:{root:'public/search',files:{
      'references.json':{size:refs.length,md5:'a'.repeat(32)}
    }}}
    window.akeFetch = async () => new Response(refs)
    initialize()
    const search = async () => (await window.AKESearchData.search('office')).results.map(row => row.targets.map(target => target.id))
    const shown = await search()
    mission.hidden = true
    const hidden = await search()
    showHidden = true
    return [shown, hidden, await search()]
  }, modules.find(item => item.id === 'v3_mission'))
  const owners = [['e9m1','e9m5','e9m9'],['e9m5','e9m9']]
  expect(result).toEqual([owners, [[],[]], owners])
})


test('repeated options, returns and version gaps preserve their positions', () => {
  const player = {variant:'M', name:'recorded'}
  const runs = [
    {page:1,seconds:0,player,events:[{id:'a',seconds:0},{options:['yes','no'],seconds:1}]},
    {page:2,seconds:4,player,events:[{options:['yes','no'],seconds:4},{id:'doc',contentId:'older',seconds:5}]}
  ]
  const lines = [{id:'a', audio:'au_dlg_x', text:'{F}other{M}hello {player}'}, {id:'doc',contentId:'newer'}, {id:'b'}]
  const group = {id:'group', runs, lines, optionGroups:[{options:[{id:'yes'},{id:'no'},{id:'extra'}]}]}
  const fragments = dialogueFragments(group)
  expect(fragments[0].prepared.ordered[0].line.text).toBe('hello recorded')
  expect(fragments[0].prepared.ordered[0].line.sourceText).toBe(lines[0].text)
  expect(lines[0].text).toBe('{F}other{M}hello {player}')
  expect(fragments.map(entry => entry.prepared.ordered.map(row => row.seconds))).toEqual([[0,1],[4,5]])
  expect(fragments[1].prepared.ordered[1].line).toBeUndefined()
  expect(fragments[0].prepared.other).toEqual([])
  expect(fragments[1].prepared.other).toHaveLength(2)
  expect(fragments[1].prepared.other[0].id).toBe('b')
})

test('a recorded chat follows the observed response and does not infer a choice from a shared destination', () => {
  const id = 'sns_x'
  const options = {a:{optionNextContentId:3}, b:{optionNextContentId:5}}
  const nodes = {
    1:{contentId:1, preContentId:0, dialogOptionIds:['a','b']},
    3:{contentId:3, content:{text:'other'}},
    5:{contentId:5, content:{text:'recorded'}}
  }
  function sequence() {
    const group = snsGroup(id, {SNSDialogTable:{[id]:{dialogContentData:nodes}}, SNSDialogOptionTable:options},
      'x', {t:key=>key, speaker:()=>'', avatar:()=>''})
    return dialogueSequence(group,[{page:1,events:[{seconds:1,options:['a','b']},{seconds:2,id:'sns_x#5'}]}])
  }
  const {ordered,other} = sequence()
  expect(ordered[0].selectedId).toBe('b')
  expect(ordered[1].line.text).toBe('recorded')
  expect(other[0].line.text).toBe('other')
  options.a.optionNextContentId = 5
  expect(sequence().ordered[0].selectedId).toBeUndefined()
})

test('mission audio follows local AudioDialog names, including voice-only chat nodes', () => {
  const table = {
    1:{path:'episode/AU_radio_e1m2_2_001.WEM',wavDurationEN:0},
    2:{path:'episode/au_radio_e1m2_2_001_m.wem'},
    3:{path:'episode/au_remotecomm_x_f.wem'},
    4:{path:'au_dlg_x'},
    5:{path:''}
  }
  const index = missionVoiceIndex(table)
  expect(resolveMissionVoice(index, 'au_radio_e1m2_2_001')).toEqual({id:'AU_radio_e1m2_2_001'})
  expect(resolveMissionVoice(index, 'au_remotecomm_x')).toEqual({id:'au_remotecomm_x_f'})
  for (const key of ['', '0', 'au_dlg_unknown']) expect(resolveMissionVoice(index, key)).toBeNull()
  expect(resolveMissionVoice(missionVoiceIndex({}), 'au_dlg_x')).toBeNull()
  const nodes = {1:{contentId:1,preContentId:0,contentType:5,contentParam:['au_dlg_x']}}
  const group = snsGroup('chat', {SNSDialogTable:{chat:{dialogContentData:nodes}}}, null,
    {t:key=>key, speaker:()=>'', avatar:()=>''})
  expect(group.lines[0].text).toBe('voiceMessage')
  expect(resolveMissionVoice(index, group.lines[0].audio)).toEqual({id:'au_dlg_x'})
})

test('mission panels share the character voice player and choose a source only on click', async ({page}) => {
  await page.route('**/mission-voice-fixture', route => route.fulfill({contentType:'text/html',body:'<!doctype html><body>'}))
  await page.goto('/mission-voice-fixture')
  await page.evaluate(async () => {
    const {default:initUI} = await import('/src/runtime/ake-ui.js')
    const {default:initPlayer} = await import('/src/runtime/ake-voice-player.js')
    const {missionVoices} = await import('/src/runtime/mission-voice.js')
    window.akeI18n = {scope:()=>key=>key,t:key=>key}
    window.AKEV3 = {table:async name => name === 'AudioDialog'
      ? {1:{path:'au_dlg_x_m.wem'},2:{path:'au_dlg_x_f.wem'}} : {}}
    window.sources = []
    window.Audio = class extends EventTarget {
      async play() { this.paused = false; window.sources.push(this.src) }
      pause() { this.paused = true }
    }
    initUI()
    initPlayer()
    const voices = missionVoices(document.body,key=>key,'M', (row, variant) => { row.dataset.variant = variant })
    for (const id of ['panel','timeline']) {
      const panel = document.createElement('section')
      panel.id = id
      panel.innerHTML = '<div class="mission-voice-tools"></div><div data-mission-audio="au_dlg_x"></div><div data-mission-audio="missing"></div>'
      document.body.append(panel)
      await voices.bind(panel)
    }
    window.closeTimeline = () => voices.stopWithin(document.querySelector('#timeline'))
  })
  await expect(page.locator('[data-ake-voice-id="au_dlg_x_m"]')).toHaveCount(2)
  await expect(page.locator('[data-mission-audio="missing"] button')).toHaveCount(0)
  await page.locator('#panel [data-mission-variant="F"]').click()
  await page.locator('#timeline [data-ake-voice-language="japanese"]').click()
  await expect(page.locator('#panel [data-ake-voice-language="japanese"]')).toHaveAttribute('aria-pressed','true')
  await expect(page.locator('[data-ake-voice-id="au_dlg_x_f"]')).toHaveCount(2)
  await expect(page.locator('[data-mission-audio][data-variant="F"]')).toHaveCount(2)
  expect(await page.evaluate(() => window.sources)).toEqual([])
  const button = page.locator('#panel [data-ake-voice-id]')
  await button.click()
  expect(await page.evaluate(() => window.sources.map(url=>new URL(url).pathname))).toEqual(['/audios/dialogs/vo/japanese/au_dlg_x_f'])
  await page.evaluate(() => window.closeTimeline())
  await expect(button).toHaveAttribute('aria-pressed','true')
  await page.locator('#timeline [data-mission-variant="M"]').click()
  await expect(button).toHaveAttribute('aria-pressed','false')
})

test('exact search uses the recorded instance, reading content and choice keys', async ({page}) => {
  await page.route('**/mission-search-fixture', route => route.fulfill({contentType:'text/html', body:'<!doctype html>'}))
  await page.goto('/mission-search-fixture')
  const results = await page.evaluate(async () => {
    const {default:initialize} = await import('/src/runtime/search-data.js')
    const tables = {
      TextTable: {a:{text:'parent'},b:{text:'focus'},c:{text:'files'},d:{text:'chat'}},
      DialogTextTable: {dlg_e6m1_9_013:{dialogText:{id:1,text:'sample'}},dlg_missing_1_001:{dialogText:{id:2,text:'unknown'}}},
      DialogOptionTable: {option_dlg_e6m1_9_1_002:{optionText:{id:3,text:'response'}}},
      RichContentTable: {text_e1m3_2:{contentList:[{content:{id:4,text:'file'}}]}},
      SNSDialogTable: {sns_gm02m27_1:{dialogContentData:{5:{content:{id:5,text:'chat'}}}}}
    }
    window.akeI18n = {getLanguageInfo:()=>({table:'CN'})}
    window.akeData = {getModules:()=>[{id:'v3_mission'}],isTokenUnlocked:()=>true,getConfig:()=>({showHidden:true})}
    window.AKESearchIndex = {v3_mission:{tables:Object.keys(tables)}}
    window.AKEV3 = {table:async name=>tables[name],text:value=>value?.text || ''}
    window.akeAssetIndex = {listJsonFiles:async()=>['e6m1','e6m1d5','e1m3','gm02m27'].map((id,i)=>({id, missionName:{key:'abcd'[i]}}))}
    const refs = JSON.stringify({
      1:[['DialogTextTable','dlg_e6m1_9_013','dialogText']],
      2:[['DialogTextTable','dlg_missing_1_001','dialogText']],
      3:[['DialogOptionTable','option_dlg_e6m1_9_1_002','optionText']],
      4:[['RichContentTable','text_e1m3_2','contentList',0,'content']],
      5:[['SNSDialogTable','sns_gm02m27_1','dialogContentData','5','content']]
    })
    const maps = {localized:{1:'sample',2:'sample unknown',3:'sample response',4:'sample file',5:'sample chat'},chinese:{}}
    window.AKEV3.preloadTextTable = async () => maps
    window.akeDataSource = {getState:()=>({baseUrl:location.origin})}
    window.akeAssetIndex.ready = {searchData:{root:'public/search',files:{
      'references.json':{size:refs.length,md5:'a'.repeat(32)}
    }}}
    window.akeFetch = async () => new Response(refs)
    initialize()
    return (await window.AKESearchData.search('sample')).results.map(row=>row.targets.map(target=>target.id))
  })
  expect(results).toEqual([['e6m1d5'],[],['e6m1d5'],['e1m3'],['gm02m27']])
})
