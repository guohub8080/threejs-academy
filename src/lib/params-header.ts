import { isNumber } from 'es-toolkit';
import type { IParamDef } from '@/data/curriculum';

function isBoolParam(p: IParamDef): boolean {
  return p.min === 0 && p.max === 1 && p.step === 1;
}

/**
 * 生成「参数区」代码头：以注释 + 常量形式写进代码最前面。
 * 布尔参数输出 true/false（key 约定 isXxx 命名），数值参数输出范围与步长。
 */
export function buildParamsHeader(params?: IParamDef[]): string {
  if (!params || params.length === 0) return '';
  const lines = params.map(p => {
    const group = p.group ? `${p.group} · ` : '';
    if (isBoolParam(p)) {
      const val = isNumber(p.default) ? p.default > 0.5 : p.default;
      return `  ${p.key}: ${val}, // ${group}${p.label}（true 开 / false 关）`;
    }
    return `  ${p.key}: ${p.default}, // ${group}${p.label} 范围 [${p.min}, ${p.max}]，步长 ${p.step}`;
  });
  return [
    '// ══════════ 可调参数区：直接修改下面的数值，点「预览/运行」生效 ══════════',
    'const PARAMS = {',
    ...lines,
    '}',
    '',
  ].join('\n');
}

/** 给代码拼上参数头（展示与运行共用，保证编辑器里看到的和运行的一致） */
export function withParamsHeader(code: string, params?: IParamDef[]): string {
  const header = buildParamsHeader(params);
  return header ? header + code : code;
}
