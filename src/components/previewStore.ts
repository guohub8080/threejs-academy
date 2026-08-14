import { atom } from 'jotai';
import type { IParamDef } from '@/data/curriculum';

export interface PreviewPayload {
  /** 唯一标识（demo id 或 'hero'），用于高亮当前正在预览的代码块 */
  key: string;
  code: string;
  params?: IParamDef[];
  title: string;
}

/** 右栏预览状态：整个应用唯一的「当前正在预览的代码」数据源 */
export const previewAtom = atom(null as PreviewPayload | null);

/** 派生：当前激活的代码块 key（用于卡片高亮） */
export const activePreviewKeyAtom = atom<string | null>(get => get(previewAtom)?.key ?? null);
