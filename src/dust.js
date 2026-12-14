import { InstancedMesh, PlaneGeometry, SpriteNodeMaterial, AdditiveBlending, Vector2 } from 'three/webgpu'
import { instanceIndex, hash, uniform, uv, vec2, vec3, vec4, float, mix, smoothstep, sin, time, length, fract } from 'three/tsl'
import { uFocus } from './shared.js'

/**
 * Dust and pollen hanging in the air between the lens and the hills. Each mote is far
 * out of focus, so it renders as a bokeh disc; the ones nearest the camera are the
 * largest and faintest. They are the brightest small things in frame, so in HDR they
 * read as actual specular sparkle.
 */
export function createDust(count = 64) {
  const view = uniform(new Vector2(1, 1)) // frustum size at distance 1
  const i = float(instanceIndex)
  const h = (k) => hash(i.mul(1.37).add(k))

  const depth = mix(2.0, 8.5, h(1).pow(0.8))
  const drift = time.mul(mix(0.004, 0.012, h(5)))
  const x = fract(h(2).add(drift)).sub(0.5).mul(1.3)
  const y = h(3).sub(0.5).mul(1.2).add(sin(time.mul(0.11).add(h(4).mul(40))).mul(0.03))

  const material = new SpriteNodeMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: AdditiveBlending,
  })
  material.positionNode = vec3(x.mul(view.x).mul(depth), y.mul(view.y).mul(depth), depth.negate())

  const near = smoothstep(8.5, 2.0, depth) // 1 = right in front of the lens
  const sizeNode = mix(0.016, 0.15, near.mul(near).mul(near)).mul(mix(0.6, 1.4, h(6))).mul(uFocus.mul(0.35).add(0.65)).mul(view.x.div(view.y).min(1).max(0.45))
  material.scaleNode = vec2(sizeNode, sizeNode)

  const r = length(uv().sub(0.5)).mul(2)
  const disc = smoothstep(1.0, 0.86, r)
  const ringed = disc.mul(mix(0.75, 1.0, smoothstep(0.55, 0.95, r))) // slightly brighter rim, like real bokeh
  const twinkle = sin(time.mul(mix(0.3, 1.1, h(7))).add(h(8).mul(50))).mul(0.5).add(0.5)
  const fadeEdges = smoothstep(0.65, 0.5, x.abs())
  const strength = mix(0.5, 0.028, near.sqrt()).mul(mix(0.25, 1.0, twinkle.mul(twinkle))).mul(fadeEdges)
  const tone = mix(vec3(1.0, 0.5, 0.2), vec3(1.0, 0.82, 0.55), h(9))
  material.colorNode = vec4(tone.mul(2.0).mul(ringed).mul(strength), 1)

  const mesh = new InstancedMesh(new PlaneGeometry(1, 1), material, count)
  mesh.frustumCulled = false
  return { mesh, view }
}
