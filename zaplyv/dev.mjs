// Локальный запуск: npm install && npm run dev → http://localhost:3000
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import api from './api/index.js';
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg' };
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/api') return api(req, res);
  const p = normalize(path === '/' ? '/index.html' : extname(path) ? path : path + '.html');
  try { const f = await readFile(join(import.meta.dirname, 'public', p)); res.setHeader('Content-Type', T[extname(p)] || 'application/octet-stream'); res.end(f); }
  catch { res.statusCode = 404; res.end('404'); }
}).listen(process.env.PORT || 3000, () => console.log('http://localhost:' + (process.env.PORT || 3000)));
