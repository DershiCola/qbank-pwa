import { useRef, useState } from 'react';
import { BottomNav } from '../components/BottomNav';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { TopBar } from '../components/TopBar';
import { useToast } from '../components/Toast';
import { useApp } from '../context/AppContext';
import { db } from '../db/db';
import { buildBackupFile, validateBackup } from '../lib/backup';
import type { BackupFile } from '../types';

function downloadJson(filename: string, text: string) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export function SettingsPage() {
  const { bank } = useApp();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmImport, setConfirmImport] = useState<{ data: BackupFile } | null>(null);

  const doExport = async () => {
    const [progress, attempts, favorites, examRecords, settings] = await Promise.all([
      db.progress.toArray(),
      db.attempts.toArray(),
      db.favorites.toArray(),
      db.examRecords.toArray(),
      db.settings.toArray(),
    ]);
    const backup = buildBackupFile(new Date().toISOString(), {
      progress,
      attempts,
      favorites,
      examRecords,
      settings: settings.filter((s) => s.key !== 'examDraft'),
    });
    downloadJson(`刷题备份-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(backup, null, 2));
    toast('已导出备份文件');
  };

  const handleFile = async (file: File) => {
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const res = validateBackup(parsed);
      if (!res.ok) {
        toast(`导入失败：${res.error}`);
        return;
      }
      setConfirmImport({ data: res.data });
    } catch {
      toast('导入失败：文件不是合法 JSON');
    }
  };

  const applyImport = async (data: BackupFile) => {
    await db.transaction('rw', db.progress, db.attempts, db.favorites, db.examRecords, db.settings, async () => {
      await db.progress.bulkPut(data.progress);
      await db.attempts.bulkPut(data.attempts);
      await db.favorites.bulkPut(data.favorites);
      await db.examRecords.bulkPut(data.examRecords);
      for (const s of data.settings) {
        if (s.key !== 'examDraft') await db.settings.put(s);
      }
    });
    setConfirmImport(null);
    toast('导入成功');
  };

  const doClear = async () => {
    await db.transaction('rw', db.progress, db.attempts, db.favorites, db.examRecords, db.settings, async () => {
      await db.progress.clear();
      await db.attempts.clear();
      await db.favorites.clear();
      await db.examRecords.clear();
      await db.settings.where('key').anyOf('lastSession', 'examDraft').delete();
    });
    setConfirmClear(false);
    toast('刷题记录已清空');
  };

  return (
    <div className="page with-bottom-nav">
      <TopBar title="设置" back={false} />
      <div className="card" style={{ padding: '4px 12px' }}>
        <div className="setting-row">
          <div className="k">导出刷题数据</div>
          <button className="btn soft" style={{ minHeight: 38, padding: '6px 14px' }} onClick={() => void doExport()}>
            导出
          </button>
        </div>
        <div className="setting-row">
          <div className="k">
            导入刷题数据
            <div className="v" style={{ textAlign: 'left' }}>JSON 备份文件，导入前自动校验</div>
          </div>
          <button className="btn soft" style={{ minHeight: 38, padding: '6px 14px' }} onClick={() => fileRef.current?.click()}>
            导入
          </button>
        </div>
        <div className="setting-row">
          <div className="k">
            清空刷题记录
            <div className="v" style={{ textAlign: 'left' }}>删除进度、错题、收藏、考试记录（题库保留）</div>
          </div>
          <button className="btn danger" style={{ minHeight: 38, padding: '6px 14px' }} onClick={() => setConfirmClear(true)}>
            清空
          </button>
        </div>
      </div>

      <div className="card">
        <h3 style={{ marginBottom: 8 }}>关于</h3>
        <table className="kv-table">
          <tbody>
            <tr><td>题库</td><td>{bank?.meta.title}</td></tr>
            <tr>
              <td>题量</td>
              <td>
                单选 {bank?.meta.counts.single} · 多选 {bank?.meta.counts.multi} · 判断 {bank?.meta.counts.judge}（共 {bank?.meta.total}）
              </td>
            </tr>
            <tr><td>数据来源</td><td>{bank?.meta.sourceFile}</td></tr>
            <tr><td>存储</td><td>全部数据保存在本机（IndexedDB）</td></tr>
            <tr><td>网络</td><td>完全离线可用</td></tr>
          </tbody>
        </table>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        style={{ display: 'none' }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = '';
        }}
      />

      <ConfirmDialog
        open={confirmClear}
        title="清空所有刷题记录？"
        danger
        confirmText="确认清空"
        onConfirm={() => void doClear()}
        onCancel={() => setConfirmClear(false)}
      >
        将删除做题进度、错题、收藏和考试记录。此操作不可撤销，建议先导出备份。
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmImport !== null}
        title="确认导入？"
        confirmText="导入"
        onConfirm={() => {
          if (confirmImport) void applyImport(confirmImport.data);
        }}
        onCancel={() => setConfirmImport(null)}
      >
        <div>
          <p>
            备份包含：进度 {confirmImport?.data.progress.length ?? 0} 条 · 作答 {confirmImport?.data.attempts.length ?? 0} 条 ·
            收藏 {confirmImport?.data.favorites.length ?? 0} 条 · 考试 {confirmImport?.data.examRecords.length ?? 0} 条
          </p>
          <p style={{ marginTop: 8 }}>导入会覆盖本机现有刷题数据。</p>
        </div>
      </ConfirmDialog>

      <BottomNav />
    </div>
  );
}
