import express, { type Express } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
export function serveProductionStatic(app: Express, distPath = path.resolve(import.meta.dirname, 'public')) {
  const indexPath = path.join(distPath, 'index.html');
  if (!existsSync(indexPath)) throw new Error('Production frontend build is missing; deploy a complete release.');
  app.use(express.static(distPath, { index: 'index.html' }));
  // Never mask a missing API route with the SPA HTML or a false 200.
  app.use('/api', (_req, res) => { res.status(404).json({ error: 'API route not found' }); });
  app.get(/.*/, (_req, res) => { res.sendFile(indexPath); });
}
