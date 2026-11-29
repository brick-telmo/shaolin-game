const REPOSITORY = 'brick-telmo/shaolin-game';
const MAX_BODY_BYTES = 8192;
const MAX_TITLE_LENGTH = 120;
const MAX_DETAILS_LENGTH = 5000;
const TYPES = new Set(['bug', 'idea', 'other']);

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: {'content-type': 'application/json', 'cache-control': 'no-store'}
});

class FeedbackError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

function validate(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data))
    throw new FeedbackError(400, 'Enter your feedback and try again.');
  if (typeof data.website === 'string' && data.website.trim())
    throw new FeedbackError(400, 'Unable to submit feedback.');
  const title = typeof data.title === 'string' ? data.title.trim() : '';
  const details = typeof data.details === 'string' ? data.details.trim() : '';
  if (title.length < 4 || title.length > MAX_TITLE_LENGTH)
    throw new FeedbackError(400, `The title must be between 4 and ${MAX_TITLE_LENGTH} characters.`);
  if (!TYPES.has(data.type))
    throw new FeedbackError(400, 'Choose a feedback type.');
  if (!details || details.length > MAX_DETAILS_LENGTH)
    throw new FeedbackError(400, `Feedback must be no more than ${MAX_DETAILS_LENGTH} characters.`);
  return {title, details, type: data.type};
}

function issueBody({type, details}) {
  const typeLabel = {bug: 'Bug report', idea: 'Idea or improvement', other: 'Other feedback'}[type];
  return `## Feedback type\n${typeLabel}\n\n## What would you like to share?\n${details}\n\n---\nSubmitted through the Five Styles feedback form.`;
}

export class FeedbackService {
  constructor({token, fetcher = fetch, rateLimit, now = () => Date.now()} = {}) {
    this.token = token;
    this.fetcher = fetcher;
    this.rateLimit = rateLimit;
    this.now = now;
    this.limits = new Map();
  }

  async limit(key, maximum = 5) {
    if (this.rateLimit) return this.rateLimit(key);
    const now = this.now(), current = this.limits.get(key);
    if (!current || current.until <= now) {
      if (this.limits.size >= 1000) {
        for (const [candidate, limit] of this.limits)
          if (limit.until <= now) this.limits.delete(candidate);
        if (this.limits.size >= 1000)
          throw new FeedbackError(429, 'Too many feedback submissions. Please try again later.');
      }
      this.limits.set(key, {count: 1, until: now + 3600000});
    } else if (current.count >= maximum) {
      throw new FeedbackError(429, 'Too many feedback submissions. Please try again later.');
    } else {
      current.count++;
    }
  }

  async handle(request, clientIpOverride) {
    try {
      if (request.method !== 'POST') throw new FeedbackError(405, 'Use POST.');
      const requestUrl = new URL(request.url);
      const origin = request.headers.get('origin');
      if ((origin && origin !== requestUrl.origin) || request.headers.get('sec-fetch-site') === 'cross-site')
        throw new FeedbackError(403, 'Use the game on this site.');
      if (!request.headers.get('content-type')?.startsWith('application/json'))
        throw new FeedbackError(415, 'JSON required.');
      const raw = await request.text();
      if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES)
        throw new FeedbackError(413, 'Feedback is too large.');
      let data;
      try { data = JSON.parse(raw); } catch { throw new FeedbackError(400, 'Invalid feedback.'); }
      const feedback = validate(data);
      if (!this.token)
        throw new FeedbackError(503, 'Automatic issue creation is not configured. Please try again later.');
      const clientIp = clientIpOverride || request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
      if (this.rateLimit) await this.rateLimit(clientIp);
      else {
        await this.limit(clientIp);
        await this.limit('global', 200);
      }

      const response = await this.fetcher(`https://api.github.com/repos/${REPOSITORY}/issues`, {
        method: 'POST',
        headers: {
          accept: 'application/vnd.github+json',
          authorization: `Bearer ${this.token}`,
          'content-type': 'application/json',
          'user-agent': 'FiveFormsFeedback/1.0',
          'x-github-api-version': '2022-11-28'
        },
        body: JSON.stringify({title: feedback.title, body: issueBody(feedback)})
      });
      if (!response.ok) {
        console.error('GitHub feedback submission failed:', response.status);
        throw new FeedbackError(502, 'GitHub could not create the issue. Please try again later.');
      }
      const issue = await response.json();
      if (!issue || !Number.isSafeInteger(issue.number) || typeof issue.html_url !== 'string') {
        console.error('GitHub returned an invalid feedback issue response.');
        throw new Error('Invalid issue response.');
      }
      const issueUrl = new URL(issue.html_url);
      if (issueUrl.origin !== 'https://github.com' ||
          issueUrl.pathname !== `/brick-telmo/shaolin-game/issues/${issue.number}`) {
        console.error('GitHub returned an unexpected feedback issue URL.');
        throw new Error('Invalid issue URL.');
      }
      return json({issue: {number: issue.number, url: issueUrl.href}}, 201);
    } catch (error) {
      if (!error.status) console.error('Feedback service error:', error.message);
      return json({error: error.status ? error.message : 'Feedback is temporarily unavailable. Please try again.'}, error.status || 503);
    }
  }
}
