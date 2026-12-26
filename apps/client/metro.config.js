const http = require('node:http');

const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);

// In development, serve the API under the same origin as the app, as in production.
function proxyApi(request, response) {
  const upstream = http.request(
    {
      host: '127.0.0.1',
      port: 3000,
      method: request.method,
      path: request.url,
      headers: request.headers,
    },
    (apiResponse) => {
      response.writeHead(apiResponse.statusCode, apiResponse.headers);
      apiResponse.pipe(response);
    },
  );
  upstream.setTimeout(15000, () => upstream.destroy(new Error('The API did not respond')));
  upstream.on('error', () => {
    if (response.headersSent) return response.destroy();
    response.writeHead(502, { 'Content-Type': 'application/json' });
    response.end(JSON.stringify({ message: 'API unavailable' }));
  });
  response.on('close', () => upstream.destroy());
  request.pipe(upstream);
}

const { enhanceMiddleware } = config.server;
config.server.enhanceMiddleware = (metroMiddleware, server) => {
  const middleware = enhanceMiddleware ? enhanceMiddleware(metroMiddleware, server) : metroMiddleware;
  return (request, response, next) =>
    request.url.startsWith('/api/') ? proxyApi(request, response) : middleware(request, response, next);
};

module.exports = config;
