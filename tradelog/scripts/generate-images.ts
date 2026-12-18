/** Generate install icons and launch screens with npm run images. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'
import { BACKGROUND, LOGO, BARS, MASKABLE_ICON, SPLASH_SCREENS, splashPath } from './pwa-images.ts'

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')

type Rgb = [number, number, number]

function hexToRgb(hex: string): Rgb {
  const n = Number.parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Signed distances to the four straight edges of each slanted bar. */
function logoDistance(x: number, y: number) {
  let distance = Infinity
  for (const bar of BARS) {
    const dx = x - bar.x - (29 - y) / 3
    distance = Math.min(distance, Math.max(bar.top - y, y - 29, -dx * 0.949, (dx - 7) * 0.949))
  }
  return distance
}

const bounds = { minX: 0, maxX: 36, minY: 2, maxY: 29 }

/**
 * An RGB image of the background with the logo centred on it, `scale`
 * pixels per logo unit. Rows are PNG scanlines, each led by its filter byte.
 */
function render(width: number, height: number, scale: number): Buffer {
  const bg = hexToRgb(BACKGROUND)
  const fg = hexToRgb(LOGO)
  const stride = width * 3 + 1
  const out = Buffer.alloc(stride * height)
  // Pixel (0, 0) in logo units, so the logo's box is centred
  const originX = (bounds.minX + bounds.maxX) / 2 - width / 2 / scale
  const originY = (bounds.minY + bounds.maxY) / 2 - height / 2 / scale
  const top = Math.floor((bounds.minY - originY) * scale) - 2
  const bottom = Math.ceil((bounds.maxY - originY) * scale) + 2
  const left = Math.max(0, Math.floor((bounds.minX - originX) * scale) - 2)
  const right = Math.min(width, Math.ceil((bounds.maxX - originX) * scale) + 2)

  for (let y = 0; y < height; y++) {
    const row = y * stride
    for (let x = 0; x < width; x++) {
      let coverage = 0
      if (y >= top && y <= bottom && x >= left && x < right) {
        // Sample the pixel centre; half a pixel either side of the edge blends
        const d = logoDistance(originX + (x + 0.5) / scale, originY + (y + 0.5) / scale)
        coverage = Math.max(0, Math.min(1, 0.5 - d * scale))
      }
      const i = row + 1 + x * 3
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(bg[c] + (fg[c] - bg[c]) * coverage)
    }
  }
  return out
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8)
  head.writeUInt32BE(data.length, 0)
  head.write(type, 4, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0)
  return Buffer.concat([head, data, crc])
}

function png(width: number, height: number, scanlines: Buffer): Buffer {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8 // bits per channel
  header[9] = 2 // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(scanlines, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function write(path: string, width: number, height: number, scale: number) {
  const file = join(publicDir, path)
  mkdirSync(dirname(file), { recursive: true })
  const data = png(width, height, render(width, height, scale))
  writeFileSync(file, data)
  console.log(`${path}  ${width}×${height}  ${(data.length / 1024).toFixed(1)} KB`)
}

// Keep the maskable version inside the central 80% safe circle.
write(MASKABLE_ICON, 512, 512, 8.75)
write('icons/icon-512.png', 512, 512, 10.5)
write('icons/icon-192.png', 192, 192, 3.95)
write('icons/apple-touch-icon.png', 180, 180, 3.65)

for (const s of SPLASH_SCREENS) {
  write(splashPath(s), s.width * s.pixelRatio, s.height * s.pixelRatio, 2.8 * s.pixelRatio)
}
