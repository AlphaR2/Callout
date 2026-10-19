import { expect, test } from 'vitest';
import { PAGE_SIZE, pageWindow } from '../src/components/ui/pager';

test('a list pages six at a time and a short list is one page', () => {
  const items = Array.from({ length: 14 }, (_, i) => i);
  const first = pageWindow(items, 0);
  expect(PAGE_SIZE).toBe(6);
  expect(first.pages).toBe(3);
  expect(first.items).toEqual([0, 1, 2, 3, 4, 5]);
  expect(first.from).toBe(1);
  expect(first.to).toBe(6);
  const last = pageWindow(items, 9);
  expect(last.page).toBe(2);
  expect(last.items).toEqual([12, 13]);
  expect(last.from).toBe(13);
  expect(last.to).toBe(14);
  expect(pageWindow([1, 2], 0).pages).toBe(1);
  expect(pageWindow([], 0)).toMatchObject({ page: 0, pages: 1, total: 0, from: 0, to: 0, items: [] });
});
