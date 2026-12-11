import { KeyedLock } from './keyed-lock.js';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

describe('KeyedLock', () => {
  it('runs work for the same key one at a time, in order', async () => {
    const lock = new KeyedLock();
    const log: string[] = [];
    const job = (name: string, ms: number) =>
      lock.run('k', async () => {
        log.push(`start ${name}`);
        await sleep(ms);
        log.push(`end ${name}`);
        return name;
      });
    const results = await Promise.all([job('a', 20), job('b', 1), job('c', 5)]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(log).toEqual([
      'start a',
      'end a',
      'start b',
      'end b',
      'start c',
      'end c',
    ]);
  });

  it('lets different keys run in parallel', async () => {
    const lock = new KeyedLock();
    const log: string[] = [];
    await Promise.all([
      lock.run('x', async () => {
        log.push('x start');
        await sleep(20);
        log.push('x end');
      }),
      lock.run('y', async () => {
        log.push('y start');
        log.push('y end');
      }),
    ]);
    expect(log.indexOf('y end')).toBeLessThan(log.indexOf('x end'));
  });

  it('keeps going after a failure', async () => {
    const lock = new KeyedLock();
    await expect(
      lock.run('k', async () => Promise.reject(new Error('boom'))),
    ).rejects.toThrow('boom');
    await expect(lock.run('k', async () => 'ok')).resolves.toBe('ok');
  });
});
