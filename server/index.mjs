import express from 'express';
import { resolve } from 'node:path';
import app from './app.mjs';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 4173);
if (!['127.0.0.1', 'localhost', '::1'].includes(host) && (process.env.ADMIN_TOKEN?.length < 24 || !process.env.ADMIN_TOKEN)) {
  throw new Error('Set an ADMIN_TOKEN with at least 24 characters to allow network access.');
}

if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  const vite = await createServer({
    appType: 'spa',
    server: { middlewareMode: true, fs: { deny: ['.env', '.env.*', '**/.git/**', '**/.data/**', '**/*.{crt,pem,sqlite,sqlite-wal,sqlite-shm}'] } }
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static('dist'));
  app.get(/.*/, (_req, res) => res.sendFile(resolve('dist/index.html')));
}
const server = app.listen(port, host, () => console.log(`KaporaLink http://${host}:${server.address().port}`));
