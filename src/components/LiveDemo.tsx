import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { debounce } from 'es-toolkit';
import { Eye, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import CodeEditor from '@/components/CodeEditor';
import type { IParamDef } from '@/data/curriculum';
import { useAtomValue, useSetAtom } from 'jotai';
import { previewAtom, activePreviewKeyAtom } from '@/components/previewStore';
import { withParamsHeader } from '@/lib/params-header';
import { cn } from '@/lib/utils';

export interface ILiveDemoProps {
  /** 初始代码（demo 注册表或章节 demoCode） */
  code: string;
  params?: IParamDef[];
  title?: string;
  /** 唯一标识，用于右栏预览联动高亮 */
  demoKey: string;
  /** hero：节首主演示代码块（更高） */
  variant?: 'inline' | 'hero';
  className?: string;
}

/**
 * 正文里的可编辑代码块：编辑在原地，点「预览」把当前代码送到右栏画布运行。
 * 讲到哪里，代码块出现在哪里；右栏永远只有一个预览。
 */
export default function LiveDemo({
  code,
  params,
  title = '实时演示',
  demoKey,
  variant = 'inline',
  className,
}: ILiveDemoProps) {
  // 参数以「注释 + 常量」形式写进代码开头，编辑即生效
  const initialCode = useMemo(() => withParamsHeader(code, params), [code, params]);
  const [userCode, setUserCode] = useState(initialCode);
  const setPreview = useSetAtom(previewAtom);
  const activeKey = useAtomValue(activePreviewKeyAtom);
  const active = activeKey === demoKey;

  const handleChange = useCallback((val: string) => {
    setUserCode(val);
  }, []);

  const handleReset = useCallback(() => {
    setUserCode(initialCode);
  }, [initialCode]);

  const handlePreview = useCallback(() => {
    setPreview({ key: demoKey, code: userCode, params, title });
  }, [setPreview, demoKey, userCode, params, title]);

  // 正在预览中的代码块：编辑后防抖自动更新右栏（未激活的块仍需手动点「预览」）
  const lastSentRef = useRef<string | null>(null);
  const debouncedPushRef = useRef(
    debounce((nextCode: string) => {
      lastSentRef.current = nextCode;
      setPreview({ key: demoKey, code: nextCode, params, title });
    }, 800),
  );
  useEffect(() => {
    if (!active) return;
    if (lastSentRef.current === userCode) return; // 未变化不重推，避免闪烁
    debouncedPushRef.current(userCode);
  }, [active, userCode]);

  return (
    <div
      className={cn(
        'not-prose my-6 overflow-hidden rounded-md border bg-card/40',
        variant === 'hero' ? 'h-[460px]' : 'h-[380px]',
        active ? 'border-primary/50 shadow-[0_0_0_1px_hsl(24_90%_55%/0.3)]' : 'border-border/60',
        className,
      )}
    >
      {/* 头部：状态灯 + 标题（唯一一次）+ 动作 */}
      <div className="flex h-10 items-center justify-between gap-3 border-b border-border/40 bg-muted/30 px-3">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={cn(
              'h-1.5 w-1.5 shrink-0 rounded-full transition-colors',
              active ? 'bg-primary shadow-[0_0_6px_hsl(24_90%_55%/0.8)]' : 'bg-muted-foreground/30',
            )}
            title={active ? '正在右栏预览' : '未在预览'}
          />
          <span className="truncate text-xs font-medium text-foreground/90">{title}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            size="sm"
            variant={active ? 'default' : 'secondary'}
            onClick={handlePreview}
            className="h-7 gap-1.5 px-2.5 text-[11px]"
          >
            <Eye className="h-3.5 w-3.5" />
            {active ? '预览中' : '预览'}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={handleReset}
            className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            title="重置为初始代码"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* 主体：代码编辑器（纯编辑器，外壳就是本卡片） */}
      <div className="h-[calc(100%-2.5rem)]">
        <CodeEditor code={userCode} onChange={handleChange} className="h-full" />
      </div>
    </div>
  );
}
