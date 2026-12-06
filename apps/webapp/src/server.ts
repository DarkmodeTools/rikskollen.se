import {legacySessionRedirect,sessionForSlug} from './app/session-url';
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
// Angular validates SSR hosts; authorize only this deployment's hostnames.
const allowedHosts = (process.env['NG_ALLOWED_HOSTS'] || 'localhost,127.0.0.1')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);
const angularApp = new AngularNodeAppEngine({ allowedHosts });

const apiBaseUrl = process.env['API_BASE_URL'] || 'http://localhost:3000';

// Staging readiness checks the SSR process, internal API and migrated database.
app.get('/health', async (_req, res) => {
  try {
    const upstream = await fetch(new URL('/ready', apiBaseUrl), {
      signal: AbortSignal.timeout(3000),
    });
    res.status(upstream.ok ? 200 : 503).json({ ok: upstream.ok });
  } catch {
    res.status(503).json({ ok: false });
  }
});

// Same-origin API proxy for the production SSR server.
app.use('/api', async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const upstream = await fetch(new URL(req.originalUrl, apiBaseUrl), {
      method: req.method,
      signal: AbortSignal.timeout(10_000),
    });
    res.status(upstream.status);
    res.setHeader('content-type', upstream.headers.get('content-type') || 'application/json');
    res.send(await upstream.text());
  } catch {
    res.status(502).json({ error: 'API unavailable' });
  }
});

app.use((req,res,next)=>{
 if(!['GET','HEAD'].includes(req.method))return next();
 const first=req.path.split('/')[1];
 if(/^\d{4}-\d{2}$/.test(first) && !sessionForSlug(first)){res.status(404).send('Riksmötet stöds inte.');return;}
 try {const target=legacySessionRedirect(req.originalUrl);if(target){res.redirect(302,target);return;}}
 catch {res.status(400).send('Riksmötet stöds inte.');return;}
 next();
});

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
