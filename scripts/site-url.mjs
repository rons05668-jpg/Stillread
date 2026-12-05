const defaultSiteUrl = 'https://rons05668-jpg.github.io/Stillread/'

export function readSiteUrl() {
  const url = new URL(process.env.STILLREAD_SITE_URL ?? defaultSiteUrl)
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
    throw new Error('STILLREAD_SITE_URL must be an HTTP(S) site URL without credentials, a query, or a fragment.')
  }
  if (!url.pathname.endsWith('/')) url.pathname += '/'
  return url
}
