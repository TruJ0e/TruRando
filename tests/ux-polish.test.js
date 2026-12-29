import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import worker from '../cloudflare/worker.mjs';

const root = path.resolve(import.meta.dirname, '..');

test('index.html has light color-scheme, canonical, favicon, manifest, OG tags, and full tablist ARIA', async () => {
  const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  assert.ok(html.includes('<meta name="color-scheme" content="light">'));
  assert.ok(html.includes('<link rel="canonical" href="https://trurando.trujoedigital.com/">'));
  assert.ok(html.includes('<link rel="icon" type="image/svg+xml" href="favicon.svg">'));
  assert.ok(html.includes('<link rel="manifest" href="manifest.webmanifest">'));
  assert.ok(html.includes('property="og:title"'));
  assert.ok(html.includes('id="tab-paste"') && html.includes('aria-controls="pastePanel"'));
  assert.ok(html.includes('id="tab-image"') && html.includes('aria-controls="imagePanel"'));
  assert.ok(html.includes('role="tabpanel" aria-labelledby="tab-paste"'));
  assert.ok(html.includes('role="tabpanel" aria-labelledby="tab-image"'));
});

test('favicon.svg and manifest.webmanifest exist and manifest is valid JSON', async () => {
  const svg = await fs.readFile(path.join(root, 'favicon.svg'), 'utf8');
  assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'manifest.webmanifest'), 'utf8'));
  assert.equal(manifest.short_name, 'TruRando');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.icons[0].src, '/favicon.svg');
});

test('CSS uses high-contrast --pill-ink for bright topic pills and 44px mobile touch targets', async () => {
  const css = await fs.readFile(path.join(root, 'css/styles.css'), 'utf8');
  assert.ok(css.includes('--pill-ink: var(--ink)'), 'bright card accents must use dark ink text');
  assert.ok(css.includes('color: var(--pill-ink, #fff)'), 'group-topic must use --pill-ink');
  assert.ok(css.includes('min-height: 44px'), 'mobile controls must meet 44px touch target');
  assert.ok(css.includes('button:disabled'), 'disabled buttons must have explicit styling');
});

test('cloudflare worker enforces HTTPS 308 redirect and sets security headers', async () => {
  const httpRes = await worker.fetch(new Request('http://trurando.trujoedigital.com/'), {});
  assert.equal(httpRes.status, 308);
  assert.equal(httpRes.headers.get('location'), 'https://trurando.trujoedigital.com/');

  const fakeEnv = {
    ASSETS: {
      async fetch() {
        return new Response('<html>ok</html>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' }
        });
      }
    }
  };
  const httpsRes = await worker.fetch(new Request('https://trurando.trujoedigital.com/'), fakeEnv);
  assert.equal(httpsRes.status, 200);
  assert.equal(httpsRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(httpsRes.headers.get('x-frame-options'), 'DENY');
  assert.equal(httpsRes.headers.get('referrer-policy'), 'no-referrer');
  assert.ok(httpsRes.headers.get('strict-transport-security')?.includes('max-age=31536000'));
});

test('flashButton preserves original label across rapid double-clicks and rerollTopics disables without topics', async () => {
  const appSource = await fs.readFile(path.join(root, 'js/app.js'), 'utf8');
  assert.ok(appSource.includes('button.dataset.originalLabel'), 'flashButton must store original label in dataset');
  assert.ok(appSource.includes('flashTimers'), 'flashButton must cancel pending timer on rapid clicks');
  assert.ok(appSource.includes('rerollTopicsButton.disabled = !hasTopics'), 'rerollTopicsButton must disable when no topics exist');
  assert.ok(appSource.includes("event.key === 'Enter'"), 'Ctrl/Cmd+Enter shortcut must exist');
  assert.ok(appSource.includes("'ArrowLeft', 'ArrowRight', 'Home', 'End'"), 'keyboard tab navigation must exist');
});
