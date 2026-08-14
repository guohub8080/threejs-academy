import { useCallback, useMemo } from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { javascript } from '@codemirror/lang-javascript';
import { cn } from '@/lib/utils';

interface CodeEditorProps {
  code: string;
  onChange: (code: string) => void;
  className?: string;
}

/**
 * 纯代码编辑器（无外壳）：边框、头部、按钮一律由外层卡片（LiveDemo 等）负责，
 * 避免出现卡片套卡片的嵌套结构。
 */
export default function CodeEditor({ code, onChange, className }: CodeEditorProps) {
  const handleChange = useCallback(
    (val: string) => {
      onChange(val);
    },
    [onChange],
  );

  const extensions = useMemo(() => [javascript()], []);

  return (
    <div className={cn('h-full w-full overflow-hidden', className)}>
      <CodeMirror
        value={code}
        height="100%"
        extensions={extensions}
        onChange={handleChange}
        theme="dark"
        basicSetup={{
          lineNumbers: true,
          highlightActiveLineGutter: true,
          highlightActiveLine: true,
          foldGutter: true,
        }}
        className="h-full text-[13px]"
        style={{ height: '100%' }}
      />
    </div>
  );
}
