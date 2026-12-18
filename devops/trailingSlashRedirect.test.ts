/* oxlint-disable typescript/no-implied-eval, typescript/no-unsafe-call, typescript/no-unsafe-member-access -- runs
   the CloudFront function's source, which is untyped JS */
import { describe, expect, it } from 'vitest';
import template from '../server/cloudformation.json';

const handler = new Function(
  `${template.Resources.TrailingSlashRedirectFunction.Properties.FunctionCode}\nreturn handler;`
)();

const viewerRequest = (
  uri: string,
  query?: string,
  headers: Record<string, { value: string }> = {}
) => {
  const request = { uri, headers, rawQueryString: () => query };
  return { request, response: handler({ request }) };
};

const BROWSER =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const GPTBOT =
  'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.2; +https://openai.com/gptbot)';
const from = (host: string, userAgent: string) => ({
  host: { value: host },
  'user-agent': { value: userAgent },
});
const BETA = 'dashboard-beta.labs.transitmatters.org';
const PROD = 'dashboard.transitmatters.org';

describe('TrailingSlashRedirectFunction', () => {
  it('adds the slash and keeps the query string as sent', () => {
    expect(viewerRequest('/red/service', 'startDate=2026-01-01&to=place-a%2Cb').response).toEqual({
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: '/red/service/?startDate=2026-01-01&to=place-a%2Cb' } },
    });
  });

  it('adds the slash to a path without a query string', () => {
    expect(viewerRequest('/rapidtransit').response.headers.location.value).toBe('/rapidtransit/');
    expect(viewerRequest('/bus', '').response.headers.location.value).toBe('/bus/');
  });

  it('passes paths that already end in a slash, and files, through to S3', () => {
    for (const uri of [
      '/',
      '/red/service/',
      '/assets/index-abc123.js',
      '/static/landing/overview.json',
    ]) {
      const { request, response } = viewerRequest(uri, 'x=1');
      expect(response).toBe(request);
    }
  });

  it('turns crawlers away from beta pages', () => {
    for (const uri of ['/red/', '/red/service', '/assets/index-abc123.js']) {
      expect(viewerRequest(uri, '', from(BETA, GPTBOT)).response).toEqual({
        statusCode: 403,
        statusDescription: 'Forbidden',
      });
    }
    expect(viewerRequest('/', '', from(BETA, 'Googlebot/2.1')).response.statusCode).toBe(403);
  });

  it("lets crawlers read beta's robots.txt, and leaves browsers, link previews and prod alone", () => {
    for (const [uri, headers] of [
      ['/robots.txt', from(BETA, GPTBOT)],
      ['/red/', from(BETA, BROWSER)],
      ['/red/', from(BETA, 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)')],
      ['/red/', from(PROD, GPTBOT)],
      ['/red/', {}],
    ] as const) {
      const { request, response } = viewerRequest(uri, '', headers);
      expect(response).toBe(request);
    }
  });
});
