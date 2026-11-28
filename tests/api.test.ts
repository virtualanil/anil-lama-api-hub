import { describe, it, expect } from 'vitest';
import app from '../src/index';

describe('Anil Lama API Hub', () => {
  it('returns health status', async () => {
    const res = await app.request('https://example.com/api/v1/health');
    expect(res.status).toBe(200);
    expect((await res.json() as any).status).toBe('operational');
  });
  it('analyzes text', async () => {
    const res = await app.request('https://example.com/api/v1/text', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'Hello world', action: 'analyze' }) });
    const body = await res.json() as any;
    expect(body.data.words).toBe(2);
    expect(body.data.characters).toBe(11);
  });
  it('calculates arithmetic without eval', async () => {
    const res = await app.request('https://example.com/api/v1/calculate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expression: '(12 + 8) * 3' }) });
    expect((await res.json() as any).data.result).toBe(60);
  });
  it('rejects executable calculator input', async () => {
    const res = await app.request('https://example.com/api/v1/calculate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ expression: 'alert(1)' }) });
    expect(res.status).toBe(400);
  });
  it('validates JSON', async () => {
    const res = await app.request('https://example.com/api/v1/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ json: '{"ok":true}' }) });
    expect((await res.json() as any).data.valid).toBe(true);
  });
  it('serves documentation', async () => {
    const res = await app.request('https://example.com/docs');
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('swagger-ui');
  });
});
