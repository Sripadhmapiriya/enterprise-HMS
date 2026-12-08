const path = require('path');
const fs = require('fs');
const http = require('http');
const dotenv = require('dotenv');

const rootEnv = path.resolve(__dirname, '.env');
if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
} else {
  dotenv.config();
}

// Prevent @enterprise-hms/api from binding its own separate HTTP port.
process.env.API_NO_LISTEN = 'true';

const next = require('next');
const { app: apiApp } = require('./apps/api/dist/index.js');

const dev = process.env.NODE_ENV === 'development';
const hostname = process.env.HOST || '127.0.0.1';
const port = Number(process.env.WEB_PORT || process.env.PORT || 5024);

const nextApp = next({
  dev,
  dir: path.join(__dirname, 'apps/web'),
});
const handle = nextApp.getRequestHandler();

nextApp
  .prepare()
  .then(() => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/health' || urlPath === '/ready' || urlPath.startsWith('/api/')) {
        return apiApp(req, res);
      }
      return handle(req, res);
    });

    server.listen(port, hostname, () => {
      console.log(`Enterprise HMS unified server running at http://${hostname}:${port}`);
    });

    // Only start BullMQ worker when Redis is configured; otherwise the API uses InMemoryWorkerSimulator.
    if (process.env.REDIS_URL && process.env.REDIS_URL.startsWith('redis://')) {
      require('./apps/worker/dist/index.js');
    }
  })
  .catch((err) => {
    console.error('Failed to start unified HMS server:', err);
    process.exit(1);
  });
