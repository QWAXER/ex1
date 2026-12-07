const Router = require('@koa/router');
const fs = require('fs');
const path = require('path');
const swaggerUiDist = require('swagger-ui-dist');
const spec = require('../docs/swagger');

const router = new Router();
const distDir = swaggerUiDist.getAbsoluteFSPath();

const indexHtml = `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Users API — Swagger UI</title>
    <link rel="stylesheet" href="/api-docs/swagger-ui.css" />
  </head>
  <body>
    <div id="swagger-ui"></div>
    <script src="/api-docs/swagger-ui-bundle.js"></script>
    <script src="/api-docs/swagger-ui-standalone-preset.js"></script>
    <script>
      window.onload = function () {
        window.ui = SwaggerUIBundle({
          url: '/api-docs/swagger.json',
          dom_id: '#swagger-ui',
          deepLinking: true,
          presets: [SwaggerUIBundle.presets.apis, SwaggerUIStandalonePreset],
          plugins: [SwaggerUIBundle.plugins.DownloadUrl],
          layout: 'StandaloneLayout'
        });
      };
    </script>
  </body>
</html>`;

const allowedFiles = new Set([
  'swagger-ui.css',
  'swagger-ui-bundle.js',
  'swagger-ui-standalone-preset.js',
  'favicon-32x32.png',
  'favicon-16x16.png',
]);

router.get('/api-docs', (ctx) => {
  ctx.type = 'text/html; charset=utf-8';
  ctx.body = indexHtml;
});

router.get('/api-docs/swagger.json', (ctx) => {
  ctx.type = 'application/json; charset=utf-8';
  ctx.body = spec;
});

router.get('/api-docs/:file', (ctx) => {
  const file = ctx.params.file;

  if (!allowedFiles.has(file)) {
    ctx.throw(404, 'Not found');
  }

  ctx.type = path.extname(file);
  ctx.body = fs.createReadStream(path.join(distDir, file));
});

module.exports = router;
