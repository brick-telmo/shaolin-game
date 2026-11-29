import test from 'node:test';
import assert from 'node:assert/strict';
import {configure} from '../infra/configure.mjs';

const args = ['11111111-1111-1111-1111-111111111111', 'resource-group', 'site', 'account'];

function azure(settings) {
  const writes = [];
  return {
    writes,
    getToken: async () => 'test-token',
    fetcher: async (url, options) => {
      const path = new URL(url).pathname;
      if (options.method === 'PUT') {
        writes.push(JSON.parse(options.body).properties);
        return Response.json({});
      }
      if (path.endsWith('/listAppSettings')) return Response.json({properties: settings});
      if (path.endsWith('/listKeys')) return Response.json({primaryMasterKey: 'test-key'});
      if (path.includes('/Microsoft.Web/')) return Response.json({properties: {defaultHostname: 'site.azurestaticapps.net'}});
      return Response.json({properties: {documentEndpoint: 'https://db.example.test/'}});
    }
  };
}

test('preserves the configured public origin and unrelated settings', async () => {
  const mock = azure({PUBLIC_ORIGIN: 'https://game.example.test', SECRET: 'existing-secret'});
  await configure(args, mock);
  assert.deepEqual(mock.writes, [{
    PUBLIC_ORIGIN: 'https://game.example.test', SECRET: 'existing-secret',
    COSMOS_ENDPOINT: 'https://db.example.test/', COSMOS_KEY: 'test-key'
  }]);
});

test('uses the default hostname only when no public origin exists, and accepts an explicit override', async () => {
  const fresh = azure({});
  await configure(args, fresh);
  assert.equal(fresh.writes[0].PUBLIC_ORIGIN, 'https://site.azurestaticapps.net');
  const existing = azure({PUBLIC_ORIGIN: 'https://old.example.test', OTHER: 'kept'});
  await configure([...args, '--public-origin', 'https://new.example.test/'], existing);
  assert.equal(existing.writes[0].PUBLIC_ORIGIN, 'https://new.example.test');
  assert.equal(existing.writes[0].OTHER, 'kept');
});

test('rejects invalid overrides before acquiring a token or writing settings', async () => {
  for (const origin of ['http://game.example.test', 'https://game.example.test/path',
    'https://game.example.test/?q=1', 'https://game.example.test/#fragment',
    'https://user:password@game.example.test', 'not-a-url']) {
    let tokenRequested = false;
    await assert.rejects(configure([...args, '--public-origin', origin], {
      getToken: async () => { tokenRequested = true; return 'test-token'; }
    }), /valid HTTPS origin/);
    assert.equal(tokenRequested, false);
  }
});
