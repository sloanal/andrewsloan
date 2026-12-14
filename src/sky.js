import { MeshBasicNodeMaterial } from 'three/webgpu'
import { texture, uv, vec2, vec3, vec4, mix, smoothstep, normalize, time, mx_fractal_noise_float } from 'three/tsl'
import { IMG_ASPECT, uSun, uSunPower, sunDistance, sunGlow } from './shared.js'

/**
 * Back plate: the photo's own sky (palm and hills painted out), regraded toward dusk,
 * plus a procedural low sun and drifting cirrus whose sun-facing rims run well past
 * SDR white. Opaque, sits behind everything.
 */
export function createSkyMaterial(map) {
  const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false })
  const p = uv()

  // dusk grade: keep the horizon warm, pull the zenith down into blue
  const height = smoothstep(0.46, 1.0, p.y)
  const grade = mix(vec3(0.8, 0.57, 0.43), vec3(0.17, 0.23, 0.4), height)
  let col = texture(map, p).rgb.mul(grade)

  // cirrus: horizontally stretched fbm, confined to the upper sky
  const density = (q) => {
    const streaks = mx_fractal_noise_float(
      vec3(q.x.mul(1.7).add(time.mul(0.005)), q.y.mul(8.5), time.mul(0.011)),
      5,
      2.0,
      0.55,
    )
    const masses = mx_fractal_noise_float(vec3(q.x.mul(0.85).sub(time.mul(0.0025)), q.y.mul(3.1), 7.3), 3, 2.0, 0.5)
    const band = smoothstep(0.64, 0.8, q.y).mul(smoothstep(1.08, 0.84, q.y))
    return smoothstep(0.0, 0.55, streaks.mul(0.55).add(masses.mul(0.6)).sub(0.04)).mul(band)
  }

  const toSun = normalize(uSun.sub(p).mul(vec2(IMG_ASPECT, 1)))
  const d0 = density(p)
  const d1 = density(p.add(toSun.mul(vec2(0.016 / IMG_ASPECT, 0.016))))
  const rim = d0.sub(d1).max(0).mul(3.2).min(1) // edge that faces the sun
  const reach = sunDistance(p).mul(-1 / 0.5).exp() // light falls off away from the sun

  const shade = vec3(0.17, 0.14, 0.23).mul(mix(1.0, 0.7, height))
  const lit = vec3(3.0, 1.2, 0.55)
    .mul(rim)
    .add(vec3(0.95, 0.42, 0.3).mul(d0).mul(0.5))
    .mul(reach)
    .mul(uSunPower)
  col = mix(col, shade, d0.mul(0.72)).add(lit)

  // the sun: haze glow plus a small disc far above display white
  const dist = sunDistance(p)
  const disc = smoothstep(0.0165, 0.0135, dist)
  col = col.add(sunGlow(p)).add(vec3(34, 19, 7).mul(disc).mul(uSunPower))

  material.outputNode = vec4(col, 1)
  return material
}
