import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { approach, course, horses, newRound, step, takeoff } from '../src/course.js'
import { createHorse } from '../src/horse.js'

// Test the moving feet against the rails independently of the scoring logic.
// In horse space the rails move towards +Z, with the front rail nearest.
function checkJump(model, horse, fence, speed, timing, heading=0) {
  const r = { ...newRound(horse), speed, dir: fence.dir + heading, next: fence.number - 1 }
  const a = approach(r)
  const distance = a.late + .001 + (a.early - a.late - .002) * timing
  r.x = fence.x - distance * Math.sin(r.dir) / Math.cos(heading)
  r.z = fence.z + distance * Math.cos(r.dir) / Math.cos(heading)
  assert.ok(approach(r).ready)
  assert.ok(takeoff(r))
  const {duration, apex} = r.flight
  const shoe = new Vector3()
  let gap = Infinity
  while (r.flight) {
    step(r, 1 / 120, {x:0, y:0})
    model.update({time:r.time, speed:r.speed, phase:r.phase, jump:r.air, airborne:r.air>0,
      duration, descent:duration-apex, altitude:r.altitude})
    const centre = approach(r, fence).distance
    for (const {foot} of model.legs) {
      // Sample toe, sole and heel as each passes within a pole radius.
      for (const offset of [-.18, -.092, -.004]) {
        foot.localToWorld(shoe.set(0, -.19, offset))
        const fromRail = Math.abs(centre + shoe.z*Math.cos(heading) + shoe.x*Math.sin(heading)) - fence.spread / 2
        if (Math.abs(fromRail) < .06) gap = Math.min(gap, r.altitude + shoe.y - fence.height)
      }
    }
  }
  assert.equal(r.rails, 0)
  assert.equal(r.next, fence.number)
  assert.ok(gap > 0 && gap < .30,
    `${horse.name}, fence ${fence.number}, speed ${speed}, heading ${heading}, timing ${timing}, gap ${gap}`)
}

test('every mount clears the rails by less than 30 cm on vertical and spread fences', () => {
  for (const horse of horses) {
    const model = createHorse(horse.coat)
    try {
      for (const fence of [course[0], course.at(-1)]) {
        for (const [speed, heading] of [[5.55,0], [7.4,0], [10.65,0], [7.4,.52], [7.4,-.6]]) {
          for (const timing of [0, .5, 1]) checkJump(model, horse, fence, speed, timing, heading)
        }
      }
    } finally {
      model.dispose()
    }
  }
})
