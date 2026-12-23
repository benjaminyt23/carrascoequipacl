import test from 'node:test';
import assert from 'node:assert/strict';
import { renderPortada } from '../src/sitio-render.js';

test('Cada portada conserva su degradado aunque comparta documento con otra oculta',()=>{
  const config={nombre_negocio:'Carrasco',visual:{}};
  const portadas=[renderPortada(config),renderPortada(config),renderPortada(config)];
  const ids=portadas.map(html=>html.match(/<linearGradient id="([^"]+)"/)[1]);
  assert.equal(new Set(ids).size,3);
  portadas.forEach((html,i)=>{
    const referencias=[...html.matchAll(/stroke="url\(#([^)]+)\)"/g)].map(m=>m[1]);
    assert.equal(referencias.length,4);
    assert.ok(referencias.every(id=>id===ids[i]));
    assert.ok(!html.includes('id="metal"'));
  });
});
