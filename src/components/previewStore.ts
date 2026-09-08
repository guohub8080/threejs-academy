import { atom } from 'jotai';
import type { IParamDef } from '@/data/curriculum';

export interface PreviewPayload {
  /** 唯一标识（demo id 或 'hero'），哪个代码块在右栏，哪个按钮才显示「预览中」 */
  key: string;
  code: string;
  params?: IParamDef[];
  title: string;
}

/**
 * 右栏预览状态 = 全站唯一事实源。
 * 「预览中」高亮（activePreviewKeyAtom）由它派生：右栏装的是谁，谁才亮，
 * 从根上杜绝「按钮说 A 在预览、右栏跑的是 B」的漂移。
 */
export const previewAtom = atom(null as PreviewPayload | null);

/** 派生：当前激活的代码块 key（LiveDemo 按钮高亮的唯一依据） */
export const activePreviewKeyAtom = atom<string | null>(get => get(previewAtom)?.key ?? null);

/** 写入新预览的唯一入口 */
export const setPreviewAtom = atom(null, (_get, set, payload: PreviewPayload) => {
  set(previewAtom, payload);
});
