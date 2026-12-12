import test from 'node:test'
import assert from 'node:assert/strict'
import {
  angle, approach, clamp, course, faults, guidance, horses, limit,
  newRound, standings, step, takeoff, timeFaults,
} from '../src/course.js'

// Keep the reins pointed at the next guide point and settle to a jumping canter.
// All travel and scoring go through the same inputs as the touch controls.
function ride(r, dt, emit) {
  const a = approach(r)
  if (a?.ready && a.distance <= a.ideal && !r.flight) {
    assert.ok(takeoff(r))
    assert.equal(takeoff(r), false, 'cannot jump again in midair')
  }
  step(r, dt, {
    x: clamp(1.6 * angle(guidance(r).heading - r.dir), -1, 1),
    y: clamp(.65 * (7.5 - r.speed), -1, 1),
  }, emit)
}

function clearRound(horse, hz) {
  const r = newRound(horse)
  const cleared = []
  let landings = 0, endings = 0
  function emit(event, reason, index) {
    if (event === 'clear') {
      assert.ok(r.altitude > course[index].height && r.air > 0 && r.air < 1)
      cleared.push(index)
    }
    if (event === 'land') {
      assert.ok(Math.abs(r.phase % 1 - .344) < 1e-10)
      landings++
    }
    if (event === 'end') endings++
    if (event === 'miss' || event === 'rail') assert.fail(reason)
  }
  for (let i = 0; i < (limit + 2) * hz && !r.done; i++) ride(r, 1 / hz, emit)
  assert.ok(r.done && r.time > 0 && r.time <= limit)
  assert.deepEqual(cleared, course.map((_, i) => i))
  assert.equal(r.time, r.scoredAt, 'clock stops at the final rail')
  assert.equal(landings, course.length)
  assert.equal(r.altitude, 0)
  assert.equal(faults(r), 0)
  assert.equal(takeoff(r), false)
  step(r, 1 / hz, {x: 1, y: 1}, emit)
  assert.equal(endings, 1)
  assert.equal(standings(r, () => .5)[0].you, true)
  return r.time
}

for (const horse of horses) {
  test(horse.name + ' can win at 30 and 120 Hz', () => {
    const times = [30, 120].map(hz => clearRound(horse, hz))
    assert.ok(Math.abs(times[0] - times[1]) < .25, 'consistent round times')
  })
}

for (const [reason, pace, trigger] of [
  ['No jump', 0, () => false],
  ['Too fast', 1, a => a.distance <= a.ideal],
  ['Too slow', -1, a => a.distance <= a.ideal],
  ['Too early', 0, a => a.distance <= a.early + .3],
  ['Too late', 0, a => a.distance <= a.late - .3],
]) {
  test(reason + ' drops a rail for exactly four faults', () => {
    const r = newRound(horses[0])
    const hits = []
    for (let i = 0; i < 1200 && !r.next; i++) {
      if (!r.flight && trigger(approach(r))) assert.ok(takeoff(r))
      step(r, 1 / 120, {x: 0, y: pace}, (event, why, index) => {
        if (event === 'rail') hits.push([why, index])
      })
    }
    assert.deepEqual(hits, [[reason, 0]])
    assert.equal(r.next, 1)
    assert.equal(faults(r), 4)
  })
}

test('leaving the course costs time and a run-out, then retries the same fence', () => {
  const r = newRound(horses[0])
  const events = []
  const emit = event => events.push(event)
  for (let i = 0; i < 600 && !r.recover; i++) {
    step(r, 1 / 120, {x: i < 120 ? 1 : 0, y: 0}, emit)
  }
  const missedAt = r.time
  assert.ok(r.recover > 0)
  assert.equal(takeoff(r), false)
  for (let i = 0; i < 240 && r.recover; i++) step(r, 1 / 120, {x: 0, y: 0}, emit)
  assert.deepEqual(events, ['miss', 'reset'])
  assert.ok(r.time > missedAt && approach(r).aligned && approach(r).distance > 0)
  assert.equal(r.next, 0)
  for (let i = 0; i < 600 && !r.next; i++) ride(r, 1 / 120, emit)
  assert.equal(r.next, 1)
  assert.equal(events.at(-1), 'clear')
  assert.equal(r.runouts, 1)
  assert.equal(faults(r), 4)
})

test('time penalties start after the limit and standings prioritise faults over speed', () => {
  assert.deepEqual([limit, limit + .01, limit + 1, limit + 1.01].map(timeFaults), [0, 1, 1, 2])
  const r = {...newRound(horses[0]), time: 55, rails: 1}
  const board = standings(r, () => .5)
  const place = board.findIndex(row => row.you)
  assert.ok(place >= 2 && board[place].faults === 4)
  assert.equal(board[place].horse, r.horse.name)
  assert.ok(board.slice(0, place).every(row => row.time > r.time && row.faults === 0))
  for (const [i, next] of board.slice(1).entries()) {
    const prev = board[i]
    assert.ok(prev.faults < next.faults || (prev.faults === next.faults && prev.time <= next.time))
  }
  assert.equal(faults({...r, runouts: 1, time: limit + .1}), 9)
})
