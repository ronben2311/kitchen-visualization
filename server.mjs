import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const routes = new Map([
  ['/', 'index.html'],
  ['/index.html', 'index.html'],
  ['/app.js', 'app.js'],
  ['/layout.js', 'layout.js'],
  ['/apartment.js', 'apartment.js'],
  ['/apartment-3d.js', 'apartment-3d.js'],
  ['/living.js', 'living.js'],
  ['/kitchen-layouts.js', 'kitchen-layouts.js'],
  ['/furniture-library.js', 'furniture-library.js'],
  ['/editor-utils.js', 'editor-utils.js'],
  ['/styles.css', 'styles.css'],
  ['/vendor/three.module.js', 'node_modules/three/build/three.module.js'],
  ['/vendor/three.core.js', 'node_modules/three/build/three.core.js'],
  ['/vendor/OrbitControls.js', 'node_modules/three/examples/jsm/controls/OrbitControls.js'],
  ['/vendor/TransformControls.js', 'node_modules/three/examples/jsm/controls/TransformControls.js'],
  ['/vendor/RoundedBoxGeometry.js', 'node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'],
  ['/vendor/GLTFExporter.js', 'node_modules/three/examples/jsm/exporters/GLTFExporter.js'],
]);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
const server = http.createServer(async (req, res) => {
  const route = routes.get(new URL(req.url, 'http://localhost').pathname);
  if (!route || !['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(404).end('Not found');
    return;
  }
  try {
    const data = await readFile(path.join(root, route));
    res.writeHead(200, {
      'Content-Type': types[path.extname(route)],
      'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0',
      'Pragma': 'no-cache',
      'Expires': '0',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch (error) {
    console.error(`Cannot serve ${route}:`, error);
    res.writeHead(500).end('Unable to load visualization. Check the server console.');
  }
});
server.on('error', error => {
  console.error('Kitchen preview server failed:', error);
  process.exitCode = 1;
});
server.listen(4177, '127.0.0.1', () => {
  console.log('Kitchen visualization ready: http://127.0.0.1:4177');
});
