import test from 'node:test';
import assert from 'node:assert/strict';
import {FeedbackService} from './feedback-service.js';

const issue = {number: 42, html_url: 'https://github.com/brick-telmo/shaolin-game/issues/42'};

function request(body, {url = 'https://game.test/api/feedback', method = 'POST', headers = {}} = {}) {
  return new Request(url, {
    method,
    headers: {'content-type': 'application/json', origin: 'https://game.test', ...headers},
    ...(body === undefined ? {} : {body: typeof body === 'string' ? body : JSON.stringify(body)})
  });
}

const feedback = {type: 'idea', title: '  Add a practice mode  ', details: '  Let me practice each move.  ', website: ''};

test('creates a GitHub issue from trimmed feedback without exposing the token', async () => {
  let outbound;
  const service = new FeedbackService({
    token: 'server-secret',
    fetcher: async (url, options) => {
      outbound = {url, options};
      return Response.json(issue, {status: 201});
    }
  });
  const response = await service.handle(request(feedback, {headers: {'cf-connecting-ip': '192.0.2.1'}}));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {issue: {number: 42, url: issue.html_url}});
  assert.equal(outbound.url, 'https://api.github.com/repos/brick-telmo/shaolin-game/issues');
  assert.equal(outbound.options.headers.authorization, 'Bearer server-secret');
  assert.equal(outbound.options.headers['user-agent'], 'FiveFormsFeedback/1.0');
  assert.deepEqual(JSON.parse(outbound.options.body), {
    title: 'Add a practice mode',
    body: '## Feedback type\nIdea or improvement\n\n## What would you like to share?\nLet me practice each move.\n\n---\nSubmitted through the Five Styles feedback form.'
  });
});

test('rejects invalid and cross-origin requests without calling GitHub', async () => {
  let calls = 0;
  const service = new FeedbackService({token: 'server-secret', fetcher: async () => { calls++; return Response.json(issue); }});
  const invalid = await service.handle(request({...feedback, type: 'unknown'}));
  assert.equal(invalid.status, 400);
  const spam = await service.handle(request({...feedback, website: 'https://spam.test'}));
  assert.equal(spam.status, 400);
  const crossOrigin = await service.handle(request(feedback, {headers: {origin: 'https://other.test'}}));
  assert.equal(crossOrigin.status, 403);
  const oversized = await service.handle(request('x'.repeat(8193)));
  assert.equal(oversized.status, 413);
  assert.equal(calls, 0);
});

test('reports missing configuration and applies rate limits before contacting GitHub', async () => {
  let calls = 0;
  const missingToken = await new FeedbackService({fetcher: async () => { calls++; }}).handle(request(feedback));
  assert.equal(missingToken.status, 503);

  const limited = await new FeedbackService({
    token: 'server-secret',
    rateLimit: async () => { throw Object.assign(new Error('limited'), {status: 429}); },
    fetcher: async () => { calls++; return Response.json(issue); }
  }).handle(request(feedback));
  assert.equal(limited.status, 429);
  assert.equal(calls, 0);
});

test('does not report success when GitHub rejects the issue', async () => {
  const service = new FeedbackService({
    token: 'server-secret',
    fetcher: async () => new Response('rate limited', {status: 403})
  });
  const response = await service.handle(request(feedback));
  assert.equal(response.status, 502);
  assert.match((await response.json()).error, /could not create/i);
});

test('limits repeated submissions from the same client in the local Worker', async () => {
  const service = new FeedbackService({
    token: 'server-secret',
    fetcher: async () => Response.json(issue, {status: 201})
  });
  for (let attempt = 0; attempt < 5; attempt++)
    assert.equal((await service.handle(request(feedback, {headers: {'cf-connecting-ip': '192.0.2.2'}}))).status, 201);
  const response = await service.handle(request(feedback, {headers: {'cf-connecting-ip': '192.0.2.2'}}));
  assert.equal(response.status, 429);
});
