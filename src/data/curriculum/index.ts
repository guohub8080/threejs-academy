// 按章拆分的课程数据（内容扩写版）
import type { IChapter, ISection } from './types'
import { ch00 } from './ch00'
import { ch01 } from './ch01'
import { ch02 } from './ch02'
import { ch03 } from './ch03'
import { ch04 } from './ch04'
import { ch05 } from './ch05'
import { ch06 } from './ch06'
import { ch07 } from './ch07'
import { ch08 } from './ch08'
import { ch09 } from './ch09'

export const MOCK_CURRICULUM: IChapter[] = [
  ch00, ch01, ch02, ch03, ch04, ch05, ch06, ch07, ch08, ch09,
]

export function findSection(sectionId: string): { chapter: IChapter; section: ISection } | null {
  for (const chapter of MOCK_CURRICULUM) {
    const section = chapter.sections.find(s => s.id === sectionId)
    if (section) return { chapter, section }
  }
  return null
}

export function getTotalSectionCount(): number {
  return MOCK_CURRICULUM.reduce((acc, ch) => acc + ch.sections.length, 0)
}

export function getNextSection(sectionId: string): ISection | null {
  const all = MOCK_CURRICULUM.flatMap(ch => ch.sections)
  const idx = all.findIndex(s => s.id === sectionId)
  return idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null
}

export function getPrevSection(sectionId: string): ISection | null {
  const all = MOCK_CURRICULUM.flatMap(ch => ch.sections)
  const idx = all.findIndex(s => s.id === sectionId)
  return idx > 0 ? all[idx - 1] : null
}
