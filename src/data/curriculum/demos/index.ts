import type { IParamDef } from '../types'

export interface IInlineDemo {
  id: string
  title: string
  code: string
  params?: IParamDef[]
}

/**
 * 内嵌 demo 注册表：讲解正文中用 ```demo\n<id>\n``` 即可嵌入实时演示。
 * 按章拆分文件（demos/chXXdemos.ts），在此汇总。
 */
import { ch00Demos } from './ch00demos'
import { ch01Demos } from './ch01demos'
import { ch02Demos } from './ch02demos'
import { ch03Demos } from './ch03demos'
import { ch04Demos } from './ch04demos'
import { ch05Demos } from './ch05demos'
import { ch06Demos } from './ch06demos'
import { ch07Demos } from './ch07demos'
import { ch08Demos } from './ch08demos'
import { ch09Demos } from './ch09demos'

export const INLINE_DEMOS: Record<string, IInlineDemo> = Object.fromEntries(
  [
    ...ch00Demos,
    ...ch01Demos,
    ...ch02Demos,
    ...ch03Demos,
    ...ch04Demos,
    ...ch05Demos,
    ...ch06Demos,
    ...ch07Demos,
    ...ch08Demos,
    ...ch09Demos,
  ].map(d => [d.id, d]),
)

export function findInlineDemo(id: string): IInlineDemo | null {
  return INLINE_DEMOS[id] ?? null
}
