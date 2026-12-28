import test from 'node:test'
import assert from 'node:assert/strict'
import {planReleases, releaseNotes, reconcile} from '../tools/publish-releases.js'

const history = ['old', 'baseline', 'a', 'b', 'c']
const plan = planReleases(history, 'baseline')

test('each first-parent main commit has a stable increasing version', () => {
  assert.deepEqual(plan, [
    {tag: 'v0.1.1', sha: 'a', previous: 'baseline'},
    {tag: 'v0.1.2', sha: 'b', previous: 'a'},
    {tag: 'v0.1.3', sha: 'c', previous: 'b'}
  ])
  assert.deepEqual(planReleases(history.slice(0, -1), 'baseline'), plan.slice(0, -1))
  assert.throws(() => planReleases(history, 'absent'), /baseline/)
})

test('a withheld development commit keeps its version reserved and is never published', () => {
  const published = []
  const filtered = planReleases(history, 'baseline', new Set(['b', 'c']))
  assert.deepEqual(filtered, [plan[0]])
  assert.deepEqual(reconcile(filtered, new Map(), () => null, ({sha}) => published.push(sha)), ['v0.1.1'])
  assert.deepEqual(published, ['a'])
  assert.deepEqual(planReleases(history, 'baseline', new Set(['b'])), [plan[0], plan[2]])
})

test('catch-up generates only missing releases; reruns cannot duplicate', () => {
  const releases = new Map([['v0.1.1', {draft: false}]])
  const tags = new Map([['v0.1.1', 'a'], ['v0.1.2', 'b']])
  const calls = []
  const publish = (entry, options) => {
    calls.push([entry.tag, options])
    tags.set(entry.tag, entry.sha)
    releases.set(entry.tag, {draft: false})
  }
  assert.deepEqual(reconcile(plan, releases, tag => tags.get(tag), publish), ['v0.1.2', 'v0.1.3'])
  assert.deepEqual(calls, [
    ['v0.1.2', {tagExists: true, latest: false}],
    ['v0.1.3', {tagExists: false, latest: true}]
  ])
  assert.deepEqual(reconcile(plan, releases, tag => tags.get(tag), publish), [])
})

test('a mismatched tag or draft is never overwritten', () => {
  assert.throws(() => reconcile(plan, new Map(), () => 'wrong', () => assert.fail()), /Conflicting/)
  assert.throws(() => reconcile(plan, new Map([['v0.1.1', {draft: true}]]), () => 'a', () => assert.fail()), /draft/)
})

test('release text changes with commit contents and includes Castavo and comparison', () => {
  const notes = releaseNotes(plan[0], 'Add update [skip ci]', ['abc Change A', 'def Fix B'], 'owner/game')
  assert.match(notes, /LAST 961 — Made by Castavo/)
  assert.match(notes, /Add update/)
  assert.match(notes, /Change A/)
  assert.match(notes, /Fix B/)
  assert.doesNotMatch(notes, /skip ci/)
  assert.match(notes, /compare\/baseline\.\.\.a/)
  assert.notEqual(notes, releaseNotes(plan[1], 'Different update', [], 'owner/game'))
})
