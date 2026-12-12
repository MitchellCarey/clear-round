// Run against a production build with npm run test:browser.
import { chromium } from 'playwright'
import { preview } from 'vite'
import assert from 'node:assert/strict'

const server = await preview({ preview: { port: 0, host: '127.0.0.1' } })
let browser
try {
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true, isMobile: true,
  })
  const errors = []
  page.on('pageerror', err => errors.push(err.message))
  page.on('response', r => { if (r.status() >= 400) errors.push(r.url()) })
  await page.goto(server.resolvedUrls.local[0])
  await page.tap('#choose')
  const inspect = page.locator('#inspect')
  await inspect.tap()
  assert.equal(await inspect.getAttribute('aria-pressed'), 'true')
  await page.touchscreen.tap(195, 290)
  assert.equal(await inspect.getAttribute('aria-pressed'), 'false')
  await page.tap('#wallet')
  assert.equal(await page.locator('#name').textContent(), 'Saffron')
  assert.ok(await page.locator('#buy').isDisabled())
  for (let i=0; i<3; i++) await page.tap('#nextHorse')
  await page.tap('#nextHorse')
  assert.equal(await page.locator('#name').textContent(), 'Luna')
  await page.tap('#start')
  assert.equal(await page.locator('#cameraMode').getAttribute('aria-label'),'Switch to rider view')
  await page.tap('#cameraMode')
  assert.equal(await page.locator('#cameraMode').getAttribute('aria-label'),'Switch to chase camera')
  await page.tap('#cameraMode')
  assert.equal(await page.locator('#cameraMode').getAttribute('aria-label'),'Switch to rider view')
  // Observe readiness every rendered frame. Locator polling can miss most
  // of the timing window on the software GPU.
  await page.waitForFunction(() => document.querySelector('#jump').classList.contains('ready'))
  await page.touchscreen.tap(326, 728)
  await page.waitForFunction(() => document.querySelector('#number').textContent === '2')
  assert.equal(await page.locator('#penalty').textContent(), '0', await page.locator('#feedback').textContent())
  await page.waitForFunction(() => document.querySelector('#number').textContent === '3')
  assert.equal(await page.locator('#penalty').textContent(), '4')
  await page.tap('#pauseRide')
  await page.tap('#restart')
  assert.equal(await page.locator('#penalty').textContent(), '0')

  // Hold the stick with one thumb and jump with the other, without
  // returning to neutral between the timing cue and the jump.
  const touch = await page.context().newCDPSession(page)
  const send = (type, touchPoints=[]) => touch.send('Input.dispatchTouchEvent', {type, touchPoints})
  const pad = await page.locator('#steer').boundingBox()
  const jump = await page.locator('#jump').boundingBox()
  const button = {id:1, x:jump.x+jump.width/2, y:jump.y+jump.height/2}
  async function jumpAtPace(y, next) {
    const thumb = {id:0, x:pad.x+pad.width/2, y:pad.y+pad.height*(.5-y*.41)}
    await send('touchStart', [thumb])
    const cue = await page.waitForFunction(() => {
      const text = document.querySelector('#callout').textContent
      if (!document.querySelector('#cue').hidden && text.startsWith('Jump at')) {
        return {speed:Number(document.querySelector('#speed').textContent), metres:parseFloat(text.slice(8))}
      }
    }, null, {timeout:60000})
    await page.waitForFunction(() => document.querySelector('#jump').classList.contains('ready'))
    await send('touchStart', [thumb,button])
    await send('touchEnd')
    await page.waitForFunction(n => Number(document.querySelector('#number').textContent) === n, next)
    assert.equal(await page.locator('#penalty').textContent(), '0', await page.locator('#feedback').textContent())
    return cue.jsonValue()
  }
  const fast = await jumpAtPace(1, 2)
  const slow = await jumpAtPace(-1, 3)
  assert.ok(fast.speed > 32 && slow.speed < 22 && fast.metres > slow.metres + 2)
  assert.deepEqual(errors, [])
  console.log('Touch, camera, clear jump, knockdown, restart and two-finger pacing passed', {fast,slow})
} finally {
  await browser?.close()
  await server.close()
}
