// Behind a proxy, request.url has the server's own address, not the public one.
export function getSiteOrigin(request: Request): string {
  const host = request.headers.get("host") ?? new URL(request.url).host
  const isLocalhost = host.split(":")[0] === "localhost"
  return new URL(`${isLocalhost ? "http" : "https"}://${host}`).origin
}
