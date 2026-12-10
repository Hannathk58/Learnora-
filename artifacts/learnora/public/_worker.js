const ORIGIN = "https://learnora-d3dp.onrender.com";

export default {
  async fetch(request) {
    const incomingUrl = new URL(request.url);
    const upstreamUrl = new URL(incomingUrl.pathname + incomingUrl.search, ORIGIN);

    // Keep the browser on the Learnora Pages address while forwarding requests
    // to the existing Render app and API.
    const upstreamRequest = new Request(upstreamUrl.toString(), request);
    upstreamRequest.headers.set("x-forwarded-host", incomingUrl.host);
    upstreamRequest.headers.set("x-forwarded-proto", incomingUrl.protocol.slice(0, -1));

    const clientIp = request.headers.get("cf-connecting-ip");
    if (clientIp) upstreamRequest.headers.set("x-forwarded-for", clientIp);

    const upstreamResponse = await fetch(upstreamRequest, { redirect: "manual" });
    const responseHeaders = new Headers(upstreamResponse.headers);

    // Keep any Render-origin redirects on the public Learnora address.
    const location = responseHeaders.get("location");
    if (location) {
      try {
        const redirectUrl = new URL(location, ORIGIN);
        if (redirectUrl.hostname === "learnora-d3dp.onrender.com") {
          redirectUrl.protocol = incomingUrl.protocol;
          redirectUrl.host = incomingUrl.host;
          responseHeaders.set("location", redirectUrl.toString());
        }
      } catch {
        // Leave non-URL Location values unchanged.
      }
    }

    // If the origin sets host-only cookies, let the browser store them for
    // the public Pages hostname instead of the internal Render hostname.
    const cookies = upstreamResponse.headers.getSetCookie?.() ?? [];
    if (cookies.length) {
      responseHeaders.delete("set-cookie");
      for (const cookie of cookies) {
        responseHeaders.append(
          "set-cookie",
          cookie.replace(/;\\s*domain=[^;]+/i, ""),
        );
      }
    }

    return new Response(upstreamResponse.body, {
      status: upstreamResponse.status,
      statusText: upstreamResponse.statusText,
      headers: responseHeaders,
    });
  },
};
