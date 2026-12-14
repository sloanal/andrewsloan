import { Vector2 } from 'three/webgpu'
import { uniform, vec2, vec3, length } from 'three/tsl'

/** The reference photo is 3:2; every layer shares its UV space (y up). */
export const IMG_ASPECT = 1.5

/** Sun position in image UV (y up). */
export const uSun = uniform(new Vector2(0.43, 0.475))
/** Global depth-of-field multiplier: 1 = resting look, >1 = racked out of focus. */
export const uFocus = uniform(1)
/** Master dimmer for everything the sun adds (disc, haze, cloud rims). */
export const uSunPower = uniform(1)

/** Isotropic distance from an image UV to the sun, in image heights. */
export const sunDistance = (p) => length(p.sub(uSun).mul(vec2(IMG_ASPECT, 1)))

/** Warm in-scatter around the sun: tight core, haze halo, wide wash. Linear HDR. */
export const sunGlow = (p) => {
  const d = sunDistance(p)
  const core = d.mul(d).mul(-1 / 0.0011).exp().mul(4.5)
  const halo = d.mul(-1 / 0.075).exp().mul(1.0)
  const wide = d.mul(-1 / 0.34).exp().mul(0.24)
  return vec3(1.0, 0.64, 0.3)
    .mul(core)
    .add(vec3(1.0, 0.5, 0.22).mul(halo))
    .add(vec3(1.0, 0.56, 0.34).mul(wide))
    .mul(uSunPower)
}
