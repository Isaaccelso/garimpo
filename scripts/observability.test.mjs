import test from 'node:test';
import assert from 'node:assert/strict';
import { requestEvent, resultFlags, observe, routeName, shouldKeep } from '../src/lib/observability.ts';
test('canonical event keeps HTTP 200 business errors, correlation and no private data', async () => {
  const lines = []; const log = console.log; console.log = s => lines.push(JSON.parse(s));
  try {
    const response = await requestEvent(new Request('http://localhost/api/v1/conversas/enviar?token=SECRET', {method:'POST'}), async () => {
      await observe('send', {}, async () => { throw Error('SECRET'); }).catch(() => {});
      resultFlags({ok:false, mensagem:'SECRET'});
      return Response.json({ok:false});
    });
    assert.ok(response.headers.get('x-request-id'));
    assert.equal(lines.length, 1);
    assert.equal(lines[0].outcome, 'error');
    assert.equal(lines[0].status_code, 200);
    assert.equal(lines[0].operations[0].operation, 'send');
    assert.ok(!JSON.stringify(lines).includes('SECRET'));
    assert.equal(routeName('/api/v1/negocios/abc'), '/api/v1/negocios/[id]');
    assert.equal(shouldKeep({method:'POST',path:'/api/interno/captura/trabalhos/proximo',status_code:204,outcome:'success',duration_ms:10},()=>0.99),false);
  } finally { console.log = log; }
});
