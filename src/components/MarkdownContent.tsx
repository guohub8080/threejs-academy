import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import LiveDemo from '@/components/LiveDemo';
import { findInlineDemo } from '@/data/curriculum/demos';
import { cn } from '@/lib/utils';

interface MarkdownContentProps {
  content: string;
  className?: string;
}

/**
 * 讲解正文渲染器：
 * - 常规 Markdown（表格/代码块/引用…）走 prose 排版
 * - \`\`\`demo 代码块 → 就地渲染「左代码右预览」的实时演示组件
 */
function MarkdownContentBase({ content, className }: MarkdownContentProps) {
  return (
    <div className={cn('prose prose-sm max-w-none', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // ```demo / ```text 块不包 <pre> 外壳（避免套一层 prose 代码盒）
          pre(props) {
            const child = Array.isArray(props.children)
              ? props.children[0]
              : props.children;
            const cls = (child as { props?: { className?: string } })?.props?.className || '';
            if (String(cls).includes('language-demo') || String(cls).includes('language-text')) {
              return <>{props.children}</>;
            }
            return <pre {...props}>{props.children}</pre>;
          },
          code(props) {
            const { children, className: cls } = props;
            // ```text 代码块（图示/矩阵/伪代码）：无语言高亮，用轻量样式而非代码块观感
            if (cls?.includes('language-text')) {
              return (
                <code
                  className={cn(
                    'block font-mono text-[13px] leading-[1.75] text-[#c9d1d9]',
                    'bg-transparent px-1',
                  )}
                >
                  {children}
                </code>
              );
            }
            // ```demo 代码块：内容是 demo 注册表 id
            if (cls?.includes('language-demo')) {
              const id = String(children).trim();
              const demo = findInlineDemo(id);
              if (demo) {
                return (
                  <LiveDemo
                    code={demo.code}
                    params={demo.params}
                    title={demo.title}
                    demoKey={id}
                  />
                );
              }
              return (
                <div className="not-prose my-4 rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                  未找到内嵌演示：{id}（请检查 demos 注册表）
                </div>
              );
            }
            // 其余代码（行内/普通代码块）走默认 prose 样式
            return <code className={cls}>{children}</code>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

const MarkdownContent = memo(MarkdownContentBase);
export default MarkdownContent;
