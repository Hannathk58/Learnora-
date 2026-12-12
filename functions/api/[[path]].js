/**
 * Same-origin API proxy for the Cloudflare Pages frontend.
 *
 * Pages _redirects cannot proxy to external hosts. This Function forwards
 * /api/* requests to the existing Render API while keeping the browser-facing
 * request on class-avenue.pages.dev, so Clerk session cookies are forwarded.
 */
export async function onRequest(context) {
  const incomingUrl = new URL(context.request.url);
  const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, "https://learnora-d3dp.onrender.com");

  // Pass through the original method, headers (including Clerk session cookies),
  // and body. The response is returned unchanged to preserve status and headers.
  const upstreamRequest = new Request(upstreamUrl.toString(), context.request);
  return fetch(upstreamRequest);
}
