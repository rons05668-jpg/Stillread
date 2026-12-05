import { createHash } from 'node:crypto'
import { brotliCompress, constants, gzip } from 'node:zlib'
import { promisify } from 'node:util'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const brotli = promisify(brotliCompress)
const compress = promisify(gzip)

export const contentHash = bytes => createHash('sha256').update(bytes).digest('base64url')

export function encode(body, coding, quality = 4) {
  return coding === 'br'
    ? brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: quality } })
    : compress(body, { level: quality })
}

// Create the wire representations once, off the request path.
export async function precompress(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = join(directory, entry.name)
    if (entry.isDirectory()) {
      await precompress(file)
    } else if (/\.(html|js|css|json|svg)$/.test(entry.name)) {
      const body = await readFile(file)
      if (body.length <= 512) continue
      const prefix = file + '.' + contentHash(body)
      await Promise.all([
        encode(body, 'br', 9).then(bytes => writeFile(prefix + '.br', bytes)),
        encode(body, 'gzip', 9).then(bytes => writeFile(prefix + '.gz', bytes)),
      ])
    }
  }
}
