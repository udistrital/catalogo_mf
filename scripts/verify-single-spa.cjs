const { readFileSync, existsSync } = require('node:fs');
const { join } = require('node:path');

const bundlePath = join(__dirname, '../dist/main.js');
if (!existsSync(bundlePath)) {
  throw new Error('Falta dist/main.js: el root importa este archivo como @udistrital/catalogo-mf');
}

const bundle = readFileSync(bundlePath, 'utf8');
if (!bundle.startsWith('System.register(')) {
  throw new Error('dist/main.js no es un módulo SystemJS single-spa; no publicar el build standalone');
}

console.log('Verificado: dist/main.js es un módulo SystemJS para single-spa.');
