interface MiddlewareContext {
  request: Request;
  next: () => Promise<Response>;
}

/**
 * Bypass Cloudflare Pages Pretty-URL 308 redirects specifically for the exact
 * Google Search Console HTML verification URL so Googlebot gets a direct HTTP 200.
 */
export async function onRequest(context: MiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  if (url.pathname === '/google3f0423815a8e7623.html') {
    return new Response('google-site-verification: google3f0423815a8e7623.html', {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'SAMEORIGIN',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
      },
    });
  }
  return context.next();
}
