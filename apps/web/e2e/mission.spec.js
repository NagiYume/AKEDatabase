import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { questFlow } from '../src/runtime/mission-flow.js'

import { indexRecording, dialogueSequence, dialogueFragments, sceneMarker } from '../src/runtime/mission-recording.js'
import { snsGroup } from '../src/runtime/mission-messages.js'

const transcript = JSON.parse(readFileSync('apps/web/src/runtime/mission-transcript.json', 'utf8'))
const reference = JSON.parse(readFileSync('apps/web/src/runtime/mission-video.json', 'utf8'))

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
    const {ordered, missing} = storyIndex(new Map(rows.map(row => [row.id, row])))
    const placements = cuePositions([
      {id:'after', stepOrder:1, cue:{seconds:40}},
      {id:'before', stepOrder:Infinity, cue:{seconds:16}},
      {id:'start', stepOrder:0, cue:{seconds:32}}
    ], 2)
    return {order:ordered.map(r=>r.id), missing, count:rows.length,
      moved:[...placements]}
  }, ids)
  expect(result.order).toEqual(ids.slice(1))
  expect(result.missing).toEqual([{page:1,id:ids[0]}])
  expect(result.count).toBe(ids.length)
  expect(result.moved).toEqual([['before',-0.5]])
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


test('search preserves different owners of shared names and objective text and respects hidden modules', async ({page}) => {
  await page.route('**/mission-fixture', route => route.fulfill({contentType:'text/html', body:'<!doctype html>'}))
  await page.goto('/mission-fixture')
  const result = await page.evaluate(async () => {
    const {default: initialize} = await import('/src/runtime/search-data.js')
    let showHidden = true
    window.akeI18n = {getLanguageInfo: () => ({table: 'CN'})}
    window.akeData = {getModules: () => [{id:'v3_mission', hidden:true}], isTokenUnlocked: () => true, getConfig: () => ({showHidden})}
    window.AKESearchIndex = {v3_mission: {tables:['TextTable']}}
    const texts = {shared: {id:'1', text:'office'}, objective_e9m2_11_001: {id:'2', text:'talk'}}
    window.AKEV3 = {table: async () => texts, text: value => value?.text || ''}
    window.akeAssetIndex = {listJsonFiles: async () => ['e9m1','e9m5','e9m9'].map(id => ({id, missionName:{key:'shared'}}))}
    window.akeFetch = async () => Response.json([
      {Table:'TextTable', Path:'$.shared', Id:1},
      {Table:'TextTable', Path:'$.objective_e9m2_11_001.text', Id:2}
    ])
    initialize()
    const search = async () => (await window.AKESearchData.search('office')).results.map(row => row.targets.map(target => target.id))
    const shown = await search()
    showHidden = false
    return [shown, await search()]
  })
  expect(result).toEqual([[['e9m1','e9m5','e9m9'],['e9m5','e9m9']], [[],[]]])
})


test('repeated options, returns and version gaps preserve their positions', () => {
  const player = {variant:'M', name:'recorded'}
  const runs = [
    {page:1,seconds:0,player,events:[{id:'a',seconds:0},{options:['yes','no'],seconds:1}]},
    {page:2,seconds:4,player,events:[{options:['yes','no'],seconds:4},{id:'doc',contentId:'older',seconds:5}]}
  ]
  const lines = [{id:'a', text:'{F}other{M}hello {player}'}, {id:'doc',contentId:'newer'}, {id:'b'}]
  const group = {id:'group', runs, lines, optionGroups:[{options:[{id:'yes'},{id:'no'},{id:'extra'}]}]}
  const fragments = dialogueFragments(group)
  expect(fragments[0].prepared.ordered[0].line.text).toBe('hello recorded')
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
    window.akeFetch = async () => Response.json([
      {Table:'DialogTextTable',Path:'$.dlg_e6m1_9_013.dialogText',Id:1},
      {Table:'DialogTextTable',Path:'$.dlg_missing_1_001.dialogText',Id:2},
      {Table:'DialogOptionTable',Path:'$.option_dlg_e6m1_9_1_002.optionText',Id:3},
      {Table:'RichContentTable',Path:'$.text_e1m3_2.contentList[0].content',Id:4},
      {Table:'SNSDialogTable',Path:'$.sns_gm02m27_1.dialogContentData.5.content',Id:5}
    ])
    initialize()
    return (await window.AKESearchData.search('sample')).results.map(row=>row.targets.map(target=>target.id))
  })
  expect(results).toEqual([['e6m1d5'],[],['e6m1d5'],['e1m3'],['gm02m27']])
})
