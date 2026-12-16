import https from 'node:https'
import zlib from 'node:zlib'

const USER_AGENT = 'Mozilla/5.0 (compatible; SupermarketySlevy/1.0; +https://github.com/ShadowHunter96/supermarkety-slevy)'

/**
 * GET with redirects and decompression. Node's built-in fetch rejects lidl.cz because its
 * response headers exceed the 16 kB limit, hence the plain https client with a larger one.
 * @returns {Promise<{ status: number, body: Buffer }>}
 */
export function httpGet(url, { accept = 'text/html,application/json', redirects = 3 } = {}) {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      maxHeaderSize: 256 * 1024,
      timeout: 60_000,
      headers: { 'User-Agent': USER_AGENT, Accept: accept, 'Accept-Language': 'cs', 'Accept-Encoding': 'gzip, br' },
    }, (response) => {
      const { statusCode, headers } = response
      if (statusCode >= 300 && statusCode < 400 && headers.location && redirects > 0) {
        response.resume()
        resolve(httpGet(new URL(headers.location, url).href, { accept, redirects: redirects - 1 }))
        return
      }
      const encoding = headers['content-encoding']
      const stream = encoding === 'gzip' ? response.pipe(zlib.createGunzip())
        : encoding === 'br' ? response.pipe(zlib.createBrotliDecompress())
          : response
      const chunks = []
      stream.on('data', (chunk) => chunks.push(chunk))
      stream.on('end', () => resolve({ status: statusCode, body: Buffer.concat(chunks) }))
      stream.on('error', reject)
    })
    request.on('timeout', () => request.destroy(new Error(`Časový limit vypršel: ${url}`)))
    request.on('error', reject)
  })
}

/** Like httpGet, but fails on anything other than HTTP 200 and returns the body as text. */
export async function getText(url, options) {
  const { status, body } = await httpGet(url, options)
  if (status !== 200) throw new Error(`HTTP ${status} pro ${url}`)
  return body.toString('utf8')
}
