import { expect, test } from '@playwright/test'
import { strict as assert } from 'node:assert'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { recordingRuns } from '../src/runtime/mission-recording.js'
import { questFlow } from '../src/runtime/mission-flow.js'
import { scriptRadioQuests } from '../src/runtime/mission-actions.js'

const ids = flow => flow.ordered.map(step => step.id)
const after = (...prevQuestIdList) => ({prevQuestIdList})

test('radio placement requires a unique script objective and a matching dialogue in the same scene', () => {
  const condition = {$type:'CheckLevelScriptStageReachMax', levelId:{constValue:'scene'}, scriptId:{constValue:{scriptId:45}}}
  const rescue = {id:'rescue', objectives:[{condition:{subConditions:[condition]}}]}
  const radio = {kind:'radio', id:'help', sceneId:'scene', scriptId:'45'}
  const dialog = {...radio, kind:'dialog', id:'talk'}
  const direct = new Map([['talk',new Set(['rescue'])]])
  const locate = (steps, events) => scriptRadioQuests(steps, events, direct).get('help')
  expect(locate([rescue],[radio,dialog])).toBe('rescue')
  expect(locate([rescue],[radio,{...dialog, sceneId:'other'}])).toBeFalsy()
  expect(locate([rescue],[radio,dialog,{...radio, scriptId:'46'}])).toBeFalsy()
  expect(locate([rescue,{...rescue,id:'other'}],[radio,dialog])).toBeFalsy()
  condition.scriptId.m_variableBind = true
  expect(locate([rescue],[radio,dialog])).toBeFalsy()
})

test('P87 keeps each hidden opening with its own visible follow-up', () => {
  const mission = {
    mainPathQuests: ['4', '1'],
    questDic: {
      1: after('4'), 4: {showMode:'AlwaysHide'},
      5: {showMode:'AlwaysHide', flowIndex:1}, 6: {...after('5'), flowIndex:1}
    }
  }
  expect(ids(questFlow(mission))).toEqual(['4','1','5','6'])
  const flow = questFlow(mission, '5')
  expect(ids(flow)).toEqual(['5','6','4','1'])
  expect(flow.ordered.map(step => step.marker)).toEqual(['1A.1','1A.2','1B.1','1B.2'])
  expect(flow.ordered.every(step => step.parallel)).toBe(true)
  expect(flow.byId.get('4').previous).toEqual([])
  expect(flow.byId.get('6').next).toEqual([])
  expect(ids(questFlow(mission, '6'))).toEqual(['4','1','5','6'])
})

test('two off-path branches retain their own endings even when they share a flow index', () => {
  // gm01m22 forks at 8. Numeric ID order reverses the two endings.
  const mission = {
    mainPathQuests: ['start'],
    questDic: {
      start:{}, 8:after('start'), 21:after('8'), 16:after('21'), 12:after('16'),
      22:after('8'), 19:after('22'), 11:after('19')
    }
  }
  const flow = questFlow(mission)
  expect(ids(flow)).toEqual(['start','8','21','16','12','22','19','11'])
  expect(flow.byId.get('8').next).toEqual(['21','22'])
  expect(flow.byId.get('11').previous).toEqual(['19'])
})

test('an unranked sibling can rejoin the route without interleaving the two chains', () => {
  const mission = {
    mainPathQuests: ['a','b','c','end'],
    questDic: {
      a:{}, b:after('a'), c:after('b'), x:{flowIndex:1, showMode:'AlwaysHide'},
      y:{...after('x'),flowIndex:1}, end:after('c','y')
    }
  }
  const flow = questFlow(mission)
  expect(ids(flow)).toEqual(['a','b','c','x','y','end'])
  expect(flow.byId.get('end').previous).toEqual(['c','y'])
  expect(flow.byId.get('end').parallel).toBe(false)
  mission.mainPathQuests = ['a','b','c','x','y','end']
  expect(ids(questFlow(mission, 'x'))).toEqual(ids(flow))
})

test('an optional side flow is not postponed until the end of a long main route', () => {
  const mission = {
    mainPathQuests: ['start','a','b','c'],
    questDic: {
      start:{}, a:after('start'), b:after('a'), c:after('b'),
      x:{...after('start'),flowIndex:1,showMode:'AlwaysHide'},
      y:{...after('x'),flowIndex:1,questType:'Optional'}
    }
  }
  expect(ids(questFlow(mission))).toEqual(['start','a','x','b','y','c'])
})

test('recording times break ties only for uniquely matched dialogue objectives', () => {
  const talk = id => ({condition:{
    $type:'Beyond.Gameplay.CheckTalkOptionFinish, Gameplay.Beyond',
    _dialogId:{constValue:id}
  }})
  const mission = {
    mainPathQuests: ['start','a','end'],
    questDic: {
      start:{}, a:{...after('start'),objectiveList:[talk('left')]},
      b:{...after('start'),objectiveList:[talk('right')]}, end:after('a','b')
    }
  }
  const cues = {left:10, right:0}
  const original = ['start','a','b','end']
  expect(ids(questFlow(mission))).toEqual(original)
  expect(ids(questFlow(mission, undefined, {right:0}))).toEqual(original)
  expect(ids(questFlow(mission, undefined, cues))).toEqual(['start','b','a','end'])
  mission.questDic.end.objectiveList = [talk('right')]
  expect(ids(questFlow(mission, undefined, cues))).toEqual(original)
  mission.questDic.end.objectiveList = []
  mission.mainPathQuests = ['start','a','b','end']
  expect(ids(questFlow(mission, undefined, cues))).toEqual(original)
})

test('P11 and P52 can follow the recording while P15 retains explicit dependencies', () => {
  const dir = 'public/Json/MissionRuntimeAsset'
  test.skip(!existsSync(dir), 'Local game data unavailable')
  const {parts} = JSON.parse(readFileSync('apps/web/src/runtime/mission-video.json', 'utf8'))
  const transcript = JSON.parse(readFileSync('apps/web/src/runtime/mission-transcript.json', 'utf8'))
  for (const [page, id, from, expected] of [
    [11, 'e7m3', 16, [16,36,18,17,29]],
    [52, 'f1m7d2', 11, [11,6,7,9,4,14,5,13,8]],
    [15, 'e11m6', 4, [4,5,6,7]],
    [87, 'gm02m27d6', 5, [5,6,4,1]]
  ]) {
    const part = parts.find(p => p.page === page)
    const mission = JSON.parse(readFileSync(`${dir}/${id}.json`, 'utf8'))
    const cues = {}
    for (const run of recordingRuns(part, transcript)) cues[run.id] ??= run.seconds
    const flow = questFlow(mission, part.firstQuest?.[id], cues)
    const key = n => `${id}_q#${n}`
    const start = flow.byId.get(key(from)).index
    expect(ids(flow).slice(start, start + expected.length)).toEqual(expected.map(key))
  }
})

test('local mission assets preserve every quest, main route, and prerequisite', () => {
  const dir = 'public/Json/MissionRuntimeAsset'
  test.skip(!existsSync(dir), 'Local game data unavailable')
  const files = readdirSync(dir).filter(name => name.endsWith('.json') && !name.endsWith('_meta.json'))
  expect(files.length).toBeGreaterThan(0)
  for (const file of files) {
    const mission = JSON.parse(readFileSync(`${dir}/${file}`, 'utf8'))
    const {ordered, byId} = questFlow(mission)
    assert.equal(ordered.length, Object.keys(mission.questDic).length, file)
    assert.equal(new Set(ordered.map(step => step.marker)).size, ordered.length, file)
    assert.deepEqual(ordered.filter(step => step.mainPath).map(step => step.id), mission.mainPathQuests, file)
    for (const step of ordered) {
      assert.equal(byId.get(step.id), step, step.id)
      assert.equal(step.unresolved, false, step.id)
      assert.deepEqual(new Set(step.previous), new Set(mission.questDic[step.id].prevQuestIdList), step.id)
      for (const id of step.previous) {
        assert.ok(byId.get(id).index < step.index && byId.get(id).next.includes(step.id), step.id)
      }
    }
  }
})
