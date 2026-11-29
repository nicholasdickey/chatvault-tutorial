import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { isVaultReady, vaultReadyScript } from '../src/vault-ready.ts';
const origin = 'https://vault.example';
test('only the final vault document can uncover the WebView', () => {
  const message = JSON.stringify({ type: 'mobile-vault-ready', origin });
  assert.equal(isVaultReady(message, origin + '/', origin), true);
  for (const url of [origin + '/mobile/complete', origin + '/v1/client/handshake', 'https://other.example/']) {
    assert.equal(isVaultReady(message, url, origin), false);
  }
  assert.equal(isVaultReady('invalid', origin, origin), false);
});
test('waits for Clerk and paint, and never reveals another user or completion page', () => {
  for (const [path, user, expected] of [['/', 'expected', 1], ['/', 'wrong', 0], ['/mobile/complete', 'expected', 0]]) {
    const messages: string[] = [];
    const pending: (() => void)[] = [];
    const window = { Clerk: { loaded: false, user: { id: user }, session: {} }, ReactNativeWebView: { postMessage: (m: string) => messages.push(m) } };
    runInNewContext(vaultReadyScript(origin, 'expected'), { window, location: { origin, pathname: path }, setTimeout: (fn: () => void) => pending.push(fn), requestAnimationFrame: (fn: () => void) => pending.push(fn) });
    assert.equal(messages.length, 0);
    window.Clerk.loaded = true;
    while (pending.length) pending.shift()!();
    assert.equal(messages.length, expected);
  }
});
