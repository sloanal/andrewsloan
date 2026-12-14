import { Vector2, Vector3 } from 'three/webgpu'
import {
  attribute,
  positionGeometry,
  positionLocal,
  uniform,
  vec2,
  vec3,
  mix,
  smoothstep,
  max,
  dot,
  sin,
  cos,
  length,
  time,
  mx_noise_float,
} from 'three/tsl'
import { createText, loadFont, loadFontTexture, wipe, composeEffects, msdfThreshold } from 'lettra/three'

/**
 * "Sloan", set with Lettra (MSDF text for WebGPU + TSL).
 *
 * The cursor behaves like a patch of low sun passing over the letters: where it falls
 * the strokes shimmer like heat haze, thin out through the distance field, and their
 * retreating edges catch light well above display white. The same erosion drives the
 * intro, so the word burns in out of the haze rather than fading.
 */
export async function createWordmark() {
  const [font, map] = await Promise.all([loadFont('/concepts/los-angeles/fonts/sloan-600.json'), loadFontTexture('/concepts/los-angeles/fonts/sloan-600.png')])

  // all in text-local em units
  const ptr = uniform(new Vector2(99, 99))
  const lag = uniform(new Vector2(99, 99))
  const heat = uniform(0)
  const sunLocal = uniform(new Vector2(-1.2, -0.9))
  const pulse = uniform(0) // click ripple, 0 → 1
  const pulseAt = uniform(new Vector2(0, 0))

  const lp = positionGeometry.xy
  const blob = (c, s) => {
    const d = lp.sub(c)
    return dot(d, d).mul(-1 / s).exp()
  }
  const field = max(blob(ptr, 0.07), blob(lag, 0.16).mul(0.7)).mul(heat)

  // expanding ring from a click
  const ringR = pulse.mul(2.6)
  const ring = smoothstep(0.34, 0.0, length(lp.sub(pulseAt)).sub(ringR).abs()).mul(pulse.oneMinus()).mul(pulse.min(0.08).mul(12.5))

  const drive = max(field, ring)
  const grain = mx_noise_float(vec3(lp.mul(5.5), time.mul(0.45))) // ~ -1..1

  const sunkissed = {
    uniforms: { ptr, lag, heat, sunLocal, pulse, pulseAt },
    stages: {
      // heat shimmer: always a breath of it, a lot under the cursor
      uv: (prev) =>
        prev.add(
          vec2(sin(lp.y.mul(36).add(time.mul(5.2))), cos(lp.x.mul(29).sub(time.mul(4.1)))).mul(drive.mul(0.0024).add(0.00022)),
        ),
      // strokes evaporate toward their skeletons
      erosion: (prev) => prev.add(drive.mul(grain.mul(0.28).add(0.5))),
      color: (prev, ctx) => {
        const threshold = msdfThreshold({ erosion: ctx.erosion, aa: ctx.aa })
        const edge = smoothstep(0.13, 0.0, ctx.distance.sub(threshold))
        const burning = ctx.erosion.mul(ctx.erosion.oneMinus()).mul(4).clamp()
        // lit from below-left by the sun: warm feet, pale crowns
        const rise = smoothstep(-0.38, 0.42, lp.y)
        const body = mix(vec3(1.0, 0.8, 0.6), vec3(1.0, 0.96, 0.9), rise).mul(1.02)
        const wash = vec3(1.0, 0.48, 0.2).mul(length(lp.sub(sunLocal)).mul(-1 / 0.8).exp().mul(0.3))
        const ember = vec3(6.0, 2.2, 0.6).mul(edge).mul(burning)
        return prev.mul(body.add(wash)).add(ember)
      },
    },
  }

  const reveal = wipe({ band: 0.55 })
  const text = createText({
    font,
    map,
    text: 'Sloan',
    material: { fill: '#ffffff', effect: composeEffects(reveal, sunkissed) },
  })
  const { mesh, uniforms } = text
  mesh.material.depthTest = false
  mesh.frustumCulled = false
  uniforms.wipeIn.value = 0

  // each letter floats on its own slow swell
  const glyph = attribute('glyphIndex', 'float')
  mesh.material.positionNode = positionLocal.add(
    vec3(
      0,
      sin(time.mul(0.55).add(glyph.mul(1.15))).mul(0.014),
      sin(time.mul(0.4).add(glyph.mul(2.1))).mul(0.03),
    ),
  )

  mesh.geometry.computeBoundingBox()
  const size = mesh.geometry.boundingBox.getSize(new Vector3())

  const local = new Vector3()
  let pulseT = 1

  return {
    text,
    mesh,
    uniforms,
    /** Ink width / height in em. */
    size,
    /** Point the "sun patch" at a world-space position on the text plane. */
    setPointer(world, active, dt) {
      local.copy(world)
      mesh.worldToLocal(local)
      if (ptr.value.x > 50) lag.value.set(local.x, local.y)
      ptr.value.set(local.x, local.y)
      lag.value.x += (local.x - lag.value.x) * (1 - Math.exp(-dt * 2.6))
      lag.value.y += (local.y - lag.value.y) * (1 - Math.exp(-dt * 2.6))
      heat.value += ((active ? 1 : 0) - heat.value) * (1 - Math.exp(-dt * (active ? 5 : 1.6)))
    },
    setSun(world) {
      local.copy(world)
      mesh.worldToLocal(local)
      sunLocal.value.set(local.x, local.y)
    },
    /** Ripple of heat out from the last pointer position. */
    ignite() {
      pulseAt.value.copy(ptr.value)
      pulseT = 0
    },
    update(dt) {
      if (pulseT < 1) {
        pulseT = Math.min(1, pulseT + dt / 1.5)
        pulse.value = pulseT
      }
    },
  }
}
