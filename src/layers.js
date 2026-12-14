import { MeshBasicNodeMaterial, CustomBlending, OneFactor, OneMinusSrcAlphaFactor } from 'three/webgpu'
import { texture, uv, vec2, vec3, vec4, float, mix, smoothstep, log2, max, luminance } from 'three/tsl'
import { IMG_ASPECT, uFocus, sunGlow } from './shared.js'

/** Golden-angle spiral: evenly covers a unit disc, which is what gives round bokeh. */
function discTaps(n) {
  const taps = []
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt((i + 0.5) / n)
    const a = i * 2.399963229728653
    taps.push([Math.cos(a) * r, Math.sin(a) * r])
  }
  return taps
}

/**
 * One cut-out layer of the photo, with its own lens blur.
 *
 * Blurring per layer (colour and alpha together) is what lets a soft foreground bleed
 * over the sharp background the way a real lens does. Highlights are lifted before
 * the blur so bright specks open up into bokeh discs instead of greying out.
 *
 * @param {object} o
 * @param {import('three').Texture} o.map
 * @param {number} [o.blur]        blur radius, in image heights
 * @param {number} [o.blurBottom]  if set, radius ramps from this (bottom edge) to `blur`
 * @param {number} [o.rampTop]     uv.y where the ramp reaches `blur`
 * @param {number} [o.taps]        samples; 0 = sharp, single fetch
 * @param {number[]} [o.tint]      linear multiply
 * @param {number} [o.glow]        how much sun haze sits in front of this layer
 * @param {number} [o.highlights]  HDR lift on the brightest pixels
 */
export function createLayerMaterial({
  map,
  blur = 0,
  blurBottom = null,
  rampTop = 0.3,
  taps = 0,
  tint = [1, 1, 1],
  glow = 0,
  highlights = 0,
}) {
  const material = new MeshBasicNodeMaterial({ depthTest: false, depthWrite: false, transparent: true })
  material.blending = CustomBlending
  material.blendSrc = OneFactor
  material.blendDst = OneMinusSrcAlphaFactor
  material.blendSrcAlpha = OneFactor
  material.blendDstAlpha = OneMinusSrcAlphaFactor

  const p = uv()
  const lift = (rgb) =>
    highlights > 0 ? rgb.mul(smoothstep(0.3, 0.85, luminance(rgb)).mul(highlights).add(1)) : rgb

  let acc
  if (taps === 0) {
    const s = texture(map, p)
    acc = vec4(lift(s.rgb).mul(s.a), s.a)
  } else {
    let radius = blurBottom === null ? float(blur) : mix(float(blurBottom), float(blur), smoothstep(0.0, rampTop, p.y))
    radius = radius.mul(uFocus)
    // pick a mip so neighbouring taps overlap: no sparkle, no visible sample pattern
    const lod = log2(max(radius.mul((map.image.height * 1.7) / Math.sqrt(taps)), 1.0))
    const spread = vec2(radius.div(IMG_ASPECT), radius)
    acc = vec4(0)
    for (const [x, y] of discTaps(taps)) {
      const s = texture(map, p.add(spread.mul(vec2(x, y)))).level(lod)
      acc = acc.add(vec4(lift(s.rgb).mul(s.a), s.a))
    }
    acc = acc.div(taps)
  }

  let rgb = acc.rgb.mul(vec3(...tint))
  if (glow > 0) rgb = rgb.add(sunGlow(p).mul(glow).mul(acc.a))
  material.outputNode = vec4(rgb, acc.a) // premultiplied
  return material
}
