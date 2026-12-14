/**
 * One "look" vector in [-1, 1]² from whichever source is live: the cursor on desktop,
 * device tilt on a phone (with touch-drag as a fallback). Smoothed with a spring so the
 * scene has a little weight.
 */
export function createInput(canvas, { motionButton } = {}) {
  const state = {
    /** smoothed look, -1..1 */
    x: 0,
    y: 0,
    /** raw pointer in NDC (for hit-testing the wordmark) */
    ndcX: 0,
    ndcY: 0,
    /** is a cursor / finger currently over the scene */
    present: false,
    tilting: false,
    onTap: null,
  }
  let targetX = 0
  let targetY = 0
  let vx = 0
  let vy = 0
  let lastMove = -1e9

  const setFromEvent = (e) => {
    state.ndcX = (e.clientX / innerWidth) * 2 - 1
    state.ndcY = -((e.clientY / innerHeight) * 2 - 1)
    lastMove = performance.now()
    state.present = true
    if (!state.tilting || e.pointerType === 'mouse') {
      targetX = state.ndcX
      targetY = state.ndcY
    }
  }

  window.addEventListener('pointermove', setFromEvent, { passive: true })
  window.addEventListener('pointerdown', setFromEvent, { passive: true })
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') state.present = false
    state.onTap?.()
  })
  document.addEventListener('pointerleave', () => (state.present = false))
  window.addEventListener('blur', () => (state.present = false))

  // ---- device tilt -------------------------------------------------------------------
  let base = null
  const RANGE = 16 // degrees of tilt for full deflection
  const onOrient = (e) => {
    if (e.beta === null || e.gamma === null) return
    const landscape = Math.abs(window.orientation ?? screen.orientation?.angle ?? 0) === 90
    const sign = (window.orientation ?? screen.orientation?.angle ?? 0) === -90 ? -1 : 1
    const lr = landscape ? e.beta * sign : e.gamma
    const fb = landscape ? -e.gamma * sign : e.beta
    if (!base) base = { lr, fb }
    // the resting pose drifts toward wherever the phone is being held
    base.lr += (lr - base.lr) * 0.004
    base.fb += (fb - base.fb) * 0.004
    state.tilting = true
    targetX = Math.max(-1, Math.min(1, (lr - base.lr) / RANGE))
    targetY = Math.max(-1, Math.min(1, -(fb - base.fb) / RANGE))
  }
  const listen = () => window.addEventListener('deviceorientation', onOrient, { passive: true })

  const touch = matchMedia('(pointer: coarse)').matches
  if (touch && typeof DeviceOrientationEvent !== 'undefined') {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      // iOS: needs a tap. Offer a button, and also try on the first touch anywhere.
      const ask = async () => {
        try {
          if ((await DeviceOrientationEvent.requestPermission()) === 'granted') listen()
        } catch {}
        if (motionButton) motionButton.hidden = true
        window.removeEventListener('pointerup', ask)
      }
      if (motionButton) {
        motionButton.hidden = false
        motionButton.addEventListener('click', ask)
      }
      window.addEventListener('pointerup', ask, { once: true })
    } else {
      listen()
    }
  }

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

  state.update = (dt, t) => {
    // gentle idle sway so the scene breathes when nobody is driving
    const idle = calm ? 0 : Math.min(1, Math.max(0, (performance.now() - lastMove - 2500) / 4000))
    const swayX = Math.sin(t * 0.23) * 0.22 * (state.tilting ? 0 : idle)
    const swayY = Math.sin(t * 0.17 + 1.3) * 0.12 * (state.tilting ? 0 : idle)
    const tx = targetX * (1 - idle * 0.5) + swayX
    const ty = targetY * (1 - idle * 0.5) + swayY
    // critically damped spring
    const k = 38
    const c = 2 * Math.sqrt(k)
    vx += (k * (tx - state.x) - c * vx) * dt
    vy += (k * (ty - state.y) - c * vy) * dt
    state.x += vx * dt
    state.y += vy * dt
  }

  return state
}
