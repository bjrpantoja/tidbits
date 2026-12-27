// Shrinks photos and screenshots in the browser before they're saved to Firestore, where a
// single document can't exceed 1 MiB. Re-encoding through a canvas also drops EXIF metadata,
// including the GPS location phone cameras embed.

const PHOTO_MAX_SIDE = 1600
const SCREENSHOT_MAX_WIDTH = 1080
const THUMB_SIZE = 160
// Leaves headroom under Firestore's 1 MiB document limit for the other fields.
export const MAX_PART_BYTES = 900_000
const MAX_PARTS = 12
// WebP can't encode images taller than 16383 px, so taller ones always get split.
const MAX_PART_HEIGHT = 16000

// Camera photos are 4:3 or 16:9; screenshots are usually PNG and/or taller than ~2:1.
function looksLikeScreenshot(file, width, height) {
  return file.type === 'image/png' || /screenshot/i.test(file.name) || height / width > 1.9
}

function canvasFor(width, height) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return canvas
}

// WebP keeps text sharp at small sizes; browsers that can't encode it fall back to JPEG.
async function encode(canvas, quality) {
  let blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality))
  if (!blob || blob.type !== 'image/webp') {
    blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))
  }
  return blob
}

// Encodes the source, lowering quality until the result fits under maxBytes (or gives up).
async function encodeUnder(canvas, startQuality, maxBytes) {
  for (let quality = startQuality; quality >= 0.5; quality -= 0.1) {
    const blob = await encode(canvas, quality)
    if (blob.size <= maxBytes) return blob
  }
  return null
}

function drawScaled(bitmap, width, height, sy = 0, sh = bitmap.height) {
  const canvas = canvasFor(width, height)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(bitmap, 0, sy, bitmap.width, sh, 0, 0, width, height)
  return canvas
}

async function makeThumb(bitmap) {
  const side = Math.min(bitmap.width, bitmap.height)
  const canvas = canvasFor(THUMB_SIZE, THUMB_SIZE)
  const ctx = canvas.getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  // Square crop from the centre of photos, from the top of screenshots (where the context is).
  const sx = (bitmap.width - side) / 2
  const sy = bitmap.height > bitmap.width * 1.5 ? 0 : (bitmap.height - side) / 2
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, THUMB_SIZE, THUMB_SIZE)
  const blob = await encode(canvas, 0.6)
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(blob)
  })
}

// Splits a tall image into horizontal strips that each encode under MAX_PART_BYTES.
async function encodeInParts(bitmap, width, height, quality) {
  const minParts = Math.ceil(height / MAX_PART_HEIGHT)
  if (minParts === 1) {
    const whole = await encodeUnder(drawScaled(bitmap, width, height), quality, MAX_PART_BYTES)
    if (whole) return [whole]
  }

  for (let count = Math.max(2, minParts); count <= MAX_PARTS; count++) {
    const parts = []
    const sourceStrip = Math.ceil(bitmap.height / count)
    for (let i = 0; i < count; i++) {
      const sy = i * sourceStrip
      const sh = Math.min(sourceStrip, bitmap.height - sy)
      const stripHeight = Math.round((sh / bitmap.height) * height)
      const blob = await encodeUnder(
        drawScaled(bitmap, width, stripHeight, sy, sh),
        quality,
        MAX_PART_BYTES,
      )
      if (!blob) break
      parts.push(blob)
    }
    if (parts.length === count) return parts
  }
  throw new Error('This image is too large to save, even split into parts.')
}

// Returns { width, height, kind, thumb (data URL), parts: Uint8Array[] }.
export async function prepareImage(file) {
  if (!file.type.startsWith('image/')) throw new Error(`${file.name} isn't an image.`)

  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
  try {
    const screenshot = looksLikeScreenshot(file, bitmap.width, bitmap.height)
    const scale = screenshot
      ? Math.min(1, SCREENSHOT_MAX_WIDTH / bitmap.width)
      : Math.min(1, PHOTO_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)

    const blobs = await encodeInParts(bitmap, width, height, screenshot ? 0.85 : 0.8)
    const parts = await Promise.all(blobs.map(async (b) => new Uint8Array(await b.arrayBuffer())))

    return {
      width,
      height,
      kind: screenshot ? 'screenshot' : 'photo',
      mime: blobs[0].type,
      thumb: await makeThumb(bitmap),
      parts,
    }
  } finally {
    bitmap.close()
  }
}
