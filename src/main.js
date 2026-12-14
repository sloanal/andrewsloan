import {
  WebGPURenderer,
  RenderPipeline,
  Scene,
  PerspectiveCamera,
  Mesh,
  PlaneGeometry,
  TextureLoader,
  SRGBColorSpace,
  HalfFloatType,
  NoToneMapping,
  LinearMipmapLinearFilter,
  Vector3,
  MathUtils,
} from 'three/webgpu'
import { pass, uniform, vec3, vec4, float, mix, smoothstep, max, length, fract, sin, dot, screenUV, screenCoordinate, time } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'

import { IMG_ASPECT, uSun, uFocus, uSunPower } from './shared.js'
import { createSkyMaterial } from './sky.js'
import { createLayerMaterial } from './layers.js'
import { createWordmark } from './wordmark.js'
import { createDust } from './dust.js'
import { createInput } from './input.js'

// ---- tunables --------------------------------------------------------------------------
const FOV = 28
const OVERSCAN = 1.1 // layers are this much larger than the frame, room for parallax
const TRAVEL = { x: 0.2, y: 0.11 } // how far the camera slides at full deflection
const LOOK_AT = 13 // distance of the point the camera keeps centred
const DEPTH = { sky: 40, far: 21, mid: 13, text: 9.5, palm: 6.2, grass: 3.6 }
const HDR_PEAK = 4.5 // brightest highlight, in multiples of SDR white

const canvas = document.getElementById('scene')
const statusEl = document.getElementById('status')
const params = new URLSearchParams(location.search)

// ---- renderer --------------------------------------------------------------------------
// A half-float canvas makes WebGPU configure the swap chain for extended range, so
// values above 1.0 reach an HDR display as real highlights instead of clipping.
const renderer = new WebGPURenderer({
  canvas,
  antialias: false,
  outputType: HalfFloatType,
  forceWebGL: params.has('webgl'), // ?webgl to check the fallback path
})
renderer.toneMapping = NoToneMapping
await renderer.init()

const isWebGPU = renderer.backend.isWebGPUBackend === true
const hdrQuery = matchMedia('(dynamic-range: high)')
const uPeak = uniform(1)
const uKnee = uniform(0.6)
let hdrOverride = params.has('sdr') ? false : null
function applyDynamicRange() {
  const hdr = hdrOverride ?? (isWebGPU && hdrQuery.matches)
  uPeak.value = hdr ? HDR_PEAK : 1
  uKnee.value = hdr ? 0.95 : 0.62
  statusEl.textContent = `${hdr ? 'HDR' : 'SDR'} · ${isWebGPU ? 'WebGPU' : 'WebGL'}`
}
hdrQuery.addEventListener('change', applyDynamicRange)
window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') {
    const now = uPeak.value > 1
    hdrOverride = !now
    applyDynamicRange()
  }
})
applyDynamicRange()

// ---- scene -----------------------------------------------------------------------------
const scene = new Scene()
const camera = new PerspectiveCamera(FOV, 1, 0.1, 100)

const small = Math.max(innerWidth, innerHeight) * Math.min(devicePixelRatio, 2) < 1500
const suffix = small ? '-half' : ''
const loader = new TextureLoader()
const load = async (name) => {
  const t = await loader.loadAsync(`/concepts/los-angeles/layers/${name}${suffix}.webp`)
  t.colorSpace = SRGBColorSpace
  t.generateMipmaps = true
  t.minFilter = LinearMipmapLinearFilter
  t.anisotropy = 4
  return t
}

const [skyMap, farMap, midMap, palmMap, grassMap, wordmark] = await Promise.all([
  load('plate'),
  load('far'),
  load('mid'),
  load('palm'),
  load('grass'),
  createWordmark(),
])

const quad = new PlaneGeometry(1, 1)
const layers = []
const addLayer = (name, material, order) => {
  const mesh = new Mesh(quad, material)
  mesh.renderOrder = order
  mesh.frustumCulled = false
  mesh.userData.depth = DEPTH[name]
  scene.add(mesh)
  layers.push(mesh)
  return mesh
}

// Far to near. Focus sits on the hills and the wordmark; everything closer falls off.
addLayer('sky', createSkyMaterial(skyMap), 0)
addLayer('far', createLayerMaterial({ map: farMap, tint: [0.78, 0.66, 0.6], glow: 0.55 }), 1)
addLayer('mid', createLayerMaterial({ map: midMap, tint: [0.62, 0.52, 0.5], glow: 0.26 }), 2)
wordmark.mesh.renderOrder = 3
scene.add(wordmark.mesh)
addLayer(
  'palm',
  createLayerMaterial({ map: palmMap, blur: 0.0022, taps: 20, tint: [0.46, 0.39, 0.4], glow: 0.07 }),
  4,
)
addLayer(
  'grass',
  createLayerMaterial({
    map: grassMap,
    blur: 0.007,
    blurBottom: 0.03,
    rampTop: 0.3,
    taps: 36,
    tint: [0.74, 0.58, 0.52],
    glow: 0.12,
    highlights: 2.6,
  }),
  5,
)
const dust = createDust(small ? 22 : 34)
dust.mesh.renderOrder = 6
scene.add(dust.mesh)

// ---- post: bloom → grade → highlight roll-off ------------------------------------------
const pipeline = new RenderPipeline(renderer)
const scenePass = pass(scene, camera)
const sceneColor = scenePass.getTextureNode()
const glare = bloom(sceneColor, 0.4, 0.7, 1.25) // only what is brighter than white blooms

const uFade = uniform(0)
const graded = (() => {
  let c = sceneColor.rgb.add(glare.rgb)

  // lens vignette
  const v = length(screenUV.sub(0.5).mul(vec3(1.15, 1.0, 0).xy))
  c = c.mul(mix(1.0, 0.62, smoothstep(0.3, 0.95, v)))

  // film grain, proportional to signal so blacks stay clean
  const n = fract(sin(dot(screenCoordinate.xy.add(fract(time).mul(61.7)), vec3(12.9898, 78.233, 0).xy)).mul(43758.5453))
  c = c.mul(n.sub(0.5).mul(0.043).add(1))

  // Highlight roll-off. Below the knee nothing changes; above it values ease toward
  // the display peak (1.0 on SDR, HDR_PEAK on an HDR panel). Works on the max channel
  // so hue holds, then lets the very hottest pixels drift to white like a real sensor.
  const m = max(max(c.r, c.g), c.b)
  const over = max(m.sub(uKnee), 0).div(uPeak.sub(uKnee))
  const mapped = mix(m, uKnee.add(uPeak.sub(uKnee).mul(over.div(over.add(1)))), smoothstep(0, 1e-4, over))
  c = c.mul(mapped.div(max(m, 1e-4)))
  const whiteHot = smoothstep(uPeak.mul(1.5), uPeak.mul(9), m).mul(0.75)
  c = mix(c, vec3(mapped), whiteHot)

  return vec4(c.mul(uFade), 1)
})()
pipeline.outputNode = graded

// ---- layout ----------------------------------------------------------------------------
const tanHalf = Math.tan(MathUtils.degToRad(FOV / 2))
const frame = { pw: 1, ph: 1, ox: 0, oy: 0, vw: 1, vh: 1 }
/** Image UV (y up) → world position on the plane at distance `depth`. */
const imageToWorld = (u, v, depth, out = new Vector3()) =>
  out.set((frame.ox + (u - 0.5) * frame.pw) * depth, (frame.oy + (v - 0.5) * frame.ph) * depth, -depth)

function layout() {
  const w = innerWidth
  const h = innerHeight
  const aspect = w / h
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.setSize(w, h, false)
  camera.aspect = aspect
  camera.updateProjectionMatrix()

  // 0 = tall phone, 1 = desktop landscape
  const wide = MathUtils.smoothstep(aspect, 0.7, 1.4)

  // cover-fit the 3:2 image, then choose which part of it sits in the middle of the frame
  frame.vh = 2 * tanHalf
  frame.vw = frame.vh * aspect
  const s = Math.max(frame.vw / IMG_ASPECT, frame.vh) * OVERSCAN
  frame.pw = IMG_ASPECT * s
  frame.ph = s
  const focusU = MathUtils.lerp(0.335, 0.5, wide)
  const focusV = MathUtils.lerp(0.52, 0.53, wide)
  const slackX = Math.max(0, (frame.pw - frame.vw * 1.07) / 2)
  const slackY = Math.max(0, (frame.ph - frame.vh * 1.07) / 2)
  frame.ox = MathUtils.clamp((0.5 - focusU) * frame.pw, -slackX, slackX)
  frame.oy = MathUtils.clamp((0.5 - focusV) * frame.ph, -slackY, slackY)

  for (const mesh of layers) {
    const d = mesh.userData.depth
    mesh.scale.set(frame.pw * d, frame.ph * d, 1)
    mesh.position.set(frame.ox * d, frame.oy * d, -d)
  }
  dust.view.value.set(frame.vw, frame.vh)

  // the wordmark hangs in the air between the palm and the hills
  const textU = MathUtils.lerp(0.335, 0.52, wide)
  const textV = MathUtils.lerp(0.815, 0.7, wide)
  const textWidth = MathUtils.lerp(0.8, 0.5, wide) * frame.vw * DEPTH.text
  imageToWorld(textU, textV, DEPTH.text, wordmark.mesh.position)
  wordmark.mesh.scale.setScalar(textWidth / wordmark.size.x)
  wordmark.mesh.updateMatrixWorld(true)
  wordmark.setSun(imageToWorld(uSun.value.x, uSun.value.y, DEPTH.text))
}
window.addEventListener('resize', layout)
layout()

// ---- interaction -----------------------------------------------------------------------
const input = createInput(canvas, { motionButton: document.getElementById('motion') })
input.onTap = () => wordmark.ignite()

const ray = new Vector3()
const hit = new Vector3()
function pointerOnTextPlane() {
  ray.set(input.ndcX, input.ndcY, 0.5).unproject(camera).sub(camera.position).normalize()
  const t = (-DEPTH.text - camera.position.z) / ray.z
  return hit.copy(camera.position).addScaledVector(ray, t)
}

// ---- intro -----------------------------------------------------------------------------
const ease = (t) => 1 - Math.pow(1 - MathUtils.clamp(t, 0, 1), 3)
const still = params.has('still') // freeze on the resting frame (for screenshots)
let introT = still ? 99 : 0
uFocus.value = still ? 1 : 3.4

await wordmark.text.warmup(renderer, camera, scene)
document.getElementById('veil').classList.add('lifted')

// ---- loop ------------------------------------------------------------------------------
let last = performance.now()
const lookTarget = new Vector3(0, 0, -LOOK_AT)
const fixedLook = params.get('look')?.split(',').map(Number)

function tick(now) {
  const dt = Math.min(0.05, (now - last) / 1000)
  last = now
  const t = now / 1000

  input.update(dt, t)
  const lx = fixedLook ? fixedLook[0] : input.x
  const ly = fixedLook ? fixedLook[1] : input.y
  camera.position.set(lx * TRAVEL.x, ly * TRAVEL.y, 0)
  camera.lookAt(lookTarget)
  camera.updateMatrixWorld()

  // intro: lift exposure, rack focus in, burn the word on
  introT += dt
  uFade.value = ease(introT / 2.2)
  uFocus.value = 1 + 2.4 * (1 - ease((introT - 0.2) / 2.8))
  uSunPower.value = 0.35 + 0.65 * ease((introT - 0.3) / 3.0)
  wordmark.uniforms.wipeIn.value = ease((introT - 0.9) / 2.6)

  wordmark.setPointer(pointerOnTextPlane(), input.present, dt)
  wordmark.update(dt)

  pipeline.render()
}
renderer.setAnimationLoop(tick)

// handy while tuning from the console
window.__scene = { renderer, scene, camera, layers, wordmark, uSun, uFocus, uPeak, uKnee, input, layout, tick }
