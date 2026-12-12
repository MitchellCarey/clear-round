import test from 'node:test'
import assert from 'node:assert/strict'
import {
  angle, approach, clamp, course, faults, guidance, horses, limit, newRound, step, takeoff,
} from '../src/course.js'

// Swing out before 10, cross the oxer diagonally, then make a tighter
// rollback and come back across 11 on the opposite diagonal.
function shortcutHeading(r) {
  const f = course[r.next]
  const aim = (x, z) => Math.atan2(x - r.x, r.z - z)
  if (f?.number === 10) {
    return r.z > f.z + 13 ? aim(f.x - 5, f.z + 10) : aim(f.x, f.z)
  }
  if (f?.number === 11) {
    return r.x < f.x - 9 ? aim(f.x - 7, f.z - 10) : aim(f.x, f.z)
  }
  return guidance(r).heading
}

function ride(cut) {
  const r = newRound(horses[0])
  const crossings = []
  let metres = 0
  function score(event, reason, index) {
    if (event === 'clear') crossings.push(approach(r, course[index]).heading * 180 / Math.PI)
    if (event === 'miss' || event === 'rail') assert.fail(reason)
  }
  // Both routes use the same horse and neutral pace. Sample the controls
  // at 30 Hz and integrate the same small physics steps as the browser.
  for (let frame = 0; frame < (limit + 2) * 30 && !r.done; frame++) {
    const a = approach(r)
    if (a?.ready && a.distance <= a.ideal && !r.flight) assert.ok(takeoff(r))
    const heading = cut ? shortcutHeading(r) : guidance(r).heading
    const x = r.flight ? 0 : clamp(1.6 * angle(heading - r.dir), -1, 1)
    for (let i = 0; i < 4; i++) {
      const {x: oldX, z: oldZ, finish} = r
      step(r, 1 / 120, {x, y: 0}, score)
      if (!finish) metres += Math.hypot(r.x - oldX, r.z - oldZ)
    }
  }
  assert.ok(r.done)
  assert.equal(crossings.length, course.length)
  assert.equal(faults(r), 0)
  return {time: r.time, metres, crossings}
}

test('a precise diagonal rollback clears all twelve fences in less distance and time', () => {
  const standard = ride(false)
  const cut = ride(true)
  assert.ok(Math.abs(standard.crossings[9]) < 10 && Math.abs(standard.crossings[10]) < 10)
  assert.ok(cut.crossings[9] > 20 && cut.crossings[10] < -20)
  assert.ok(standard.metres - cut.metres > 8)
  assert.ok(standard.time - cut.time > 1)
})
