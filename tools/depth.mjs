// Estimates a depth map for the reference photo (Depth Anything V2, runs locally via ONNX).
// Usage: node tools/depth.mjs  ->  reference/depth.png (white = near)
import { pipeline, RawImage } from '@huggingface/transformers'
import sharp from 'sharp'

const SRC = 'reference/sunset.png'
const small = await sharp(SRC).resize({ width: 1344 }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const image = new RawImage(new Uint8ClampedArray(small.data), small.info.width, small.info.height, 3)

const estimator = await pipeline('depth-estimation', 'onnx-community/depth-anything-v2-base', { dtype: 'fp32' })
const { depth } = await estimator(image)
await sharp(Buffer.from(depth.data), { raw: { width: depth.width, height: depth.height, channels: 1 } })
  .resize({ width: 2688, height: 1792, kernel: 'cubic' })
  .png()
  .toFile('reference/depth.png')
console.log('depth', depth.width, depth.height)
