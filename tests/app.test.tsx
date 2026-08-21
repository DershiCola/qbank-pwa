// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { App } from '../src/App';
import { AppProvider } from '../src/context/AppContext';
import { ToastProvider } from '../src/components/Toast';
import bankData from '../data/questions.json';
import { db, setSetting } from '../src/db/db';
import { SEED_STATE_KEY } from '../src/db/seed';
import type { QuestionBank } from '../src/types';

/** 应用级冒烟测试：预灌题库后真实挂载整个 App */
const bank = bankData as unknown as QuestionBank;

beforeAll(async () => {
  await db.delete();
  await db.open();
  await db.questions.bulkPut(bank.questions);
  await setSetting(SEED_STATE_KEY, {
    version: bank.meta.generatedAt,
    total: bank.questions.length,
    meta: bank.meta,
    exam: bank.exam,
  });
});

afterEach(cleanup);

function renderApp(initialPath = '/') {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <AppProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </AppProvider>
    </MemoryRouter>,
  );
}

describe('应用冒烟', () => {
  it('首页正常渲染统计与入口', async () => {
    renderApp('/');
    expect(await screen.findByText('产改知识题库')).toBeTruthy();
    await waitFor(() => {
      expect(screen.getByText('总题数')).toBeTruthy();
      expect(screen.getByText('模拟考试')).toBeTruthy();
      expect(screen.getByText('错题本')).toBeTruthy();
    });
  });

  it('顺序刷题页能渲染第一题并可提交答案', async () => {
    renderApp('/practice/sequential');
    // 等待题库加载并渲染题目
    const q1 = bank.questions[0]!;
    await waitFor(() => {
      expect(screen.getByText(new RegExp(`第 1 / 1500 题`))).toBeTruthy();
    });
    // 题干出现
    expect(screen.getByText((c) => c.includes(q1.question.slice(0, 20)))).toBeTruthy();
    // 点选第一个选项
    const opt = screen.getAllByText((c) => typeof c === 'string' && c.includes(q1.options[0]!.text.slice(0, 10)))[0];
    fireEvent.click(opt!);
    // 提交
    fireEvent.click(screen.getByText('提交答案'));
    await waitFor(() => {
      expect(screen.getByText(/回答正确|回答错误/)).toBeTruthy();
      expect(screen.getByText('解析')).toBeTruthy();
      expect(screen.getByText(/正确答案：/)).toBeTruthy();
    });
    // 进度已持久化
    const p = await db.progress.get(q1.id);
    expect(p?.attempts).toBe(1);
  });

  it('模拟考试介绍页显示正式考试规则', async () => {
    renderApp('/exam');
    await waitFor(() => {
      expect(screen.getByText('开始考试（150 题）')).toBeTruthy();
    });
    expect(screen.getByText(/150 题 · 100 分/)).toBeTruthy();
    expect(screen.getByText('60 分钟')).toBeTruthy();
  });

  it('错题本/收藏/统计/设置页均可渲染', async () => {
    const cases: Array<[string, string]> = [
      ['/wrong', '错题重练'],
      ['/favorites', '刷收藏题'],
      ['/stats', '总体情况'],
      ['/settings', '导出刷题数据'],
      ['/category', '单选题'],
    ];
    for (const [path, marker] of cases) {
      cleanup();
      renderApp(path);
      await waitFor(() => {
        expect(screen.getAllByText((c) => typeof c === 'string' && c.includes(marker)).length).toBeGreaterThan(0);
      });
    }
  });
});
