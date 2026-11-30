// Phase 6 (the user's calls, 2026-11-30): the game is "Mất Mạng", by Hien Nguyen.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the name and the credits', () => {
  const html = readFileSync('index.html', 'utf8');

  it('the developer is credited on the offline page, on the Thực đơn page and in the README', () => {
    const offline = html.match(/<p id="start-credit"[^>]*>(.*?)<\/p>/s)?.[1] ?? '';
    expect(offline).toContain('Game by Hien Nguyen');
    const menu = html.slice(html.indexOf('<h2>Credits</h2>'));
    expect(menu).toContain('Game by Hien Nguyen');
    expect(html).toContain('<meta name="author" content="Hien Nguyen" />');
    expect(readFileSync('README.md', 'utf8')).toContain('Game by Hien Nguyen');
  });

  it('the name is Mất Mạng, no longer a working title', () => {
    expect(html).toContain('<title>Mất Mạng</title>');
    expect(readFileSync('README.md', 'utf8').split('\n')[0]).toBe('# Mất Mạng');
  });
});
