import { describe, expect, it } from 'vitest';
import { mulberry32, sample, shuffle } from '../src/lib/random';

describe('shuffle', () => {
  it('不丢元素、不重复', () => {
    const src = Array.from({ length: 100 }, (_, i) => i);
    const out = shuffle(src, mulberry32(42));
    expect(out).toHaveLength(100);
    expect([...out].sort((a, b) => a - b)).toEqual(src);
  });
  it('同种子结果可复现', () => {
    const a = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], mulberry32(7));
    const b = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], mulberry32(7));
    expect(a).toEqual(b);
  });
  it('不同种子通常不同', () => {
    const a = shuffle(Array.from({ length: 50 }, (_, i) => i), mulberry32(1));
    const b = shuffle(Array.from({ length: 50 }, (_, i) => i), mulberry32(2));
    expect(a).not.toEqual(b);
  });
  it('不修改原数组', () => {
    const src = [1, 2, 3];
    shuffle(src, mulberry32(1));
    expect(src).toEqual([1, 2, 3]);
  });
});

describe('sample', () => {
  it('抽取数量正确且不重复', () => {
    const out = sample(Array.from({ length: 100 }, (_, i) => i), 30, mulberry32(99));
    expect(out).toHaveLength(30);
    expect(new Set(out).size).toBe(30);
  });
  it('n 超过总数时返回全量打乱', () => {
    const src = [1, 2, 3, 4, 5];
    const out = sample(src, 10, mulberry32(3));
    expect([...out].sort((a, b) => a - b)).toEqual(src);
  });
  it('n=0 返回空数组', () => {
    expect(sample([1, 2, 3], 0)).toEqual([]);
  });
});

describe('mulberry32', () => {
  it('输出在 [0,1) 区间', () => {
    const rand = mulberry32(123);
    for (let i = 0; i < 1000; i++) {
      const v = rand();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });
});
