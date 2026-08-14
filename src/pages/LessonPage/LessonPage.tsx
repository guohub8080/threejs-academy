import { useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Circle,
  Clock,
  Flame,
  BookOpen,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import {
  findSection,
  getNextSection,
  getPrevSection,
} from '@/data/curriculum';
import { useProgress } from '@/hooks/useProgress';
import ThreeIframeDemo from '@/components/ThreeIframeDemo';
import LiveDemo from '@/components/LiveDemo';
import MarkdownContent from '@/components/MarkdownContent';
import { useAtomValue, useSetAtom } from 'jotai';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { previewAtom } from '@/components/previewStore';
import { withParamsHeader } from '@/lib/params-header';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const DIFFICULTY_LABEL: Record<number, string> = {
  1: '入门',
  2: '进阶',
  3: '挑战',
};

const DIFFICULTY_COLOR: Record<number, string> = {
  1: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  2: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  3: 'bg-red-500/10 text-red-400 border-red-500/20',
};

export default function LessonPage() {
  const { chapterId, sectionId } = useParams<{ chapterId: string; sectionId: string }>();
  const navigate = useNavigate();
  const { isCompleted, toggleCompleted, markVisited } = useProgress();

  const result = useMemo(() => {
    if (!sectionId) return null;
    return findSection(sectionId);
  }, [sectionId]);

  const section = result?.section;
  const chapter = result?.chapter;

  // 右栏预览状态（jotai 全局原子）：默认装载本节主演示
  const preview = useAtomValue(previewAtom);
  const setPreview = useSetAtom(previewAtom);

  useEffect(() => {
    if (sectionId) markVisited(sectionId);
  }, [sectionId, markVisited]);

  // 切节时重置预览为主演示（带参数头）
  useEffect(() => {
    if (section) {
      setPreview({
        key: 'hero',
        code: withParamsHeader(section.demoCode, section.params),
        params: section.params,
        title: `主演示：${section.title}`,
      });
    }
  }, [section?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleToggleCompleted = () => {
    if (!section) return;
    toggleCompleted(section.id);
    const done = !isCompleted(section.id);
    toast.success(done ? '🎉 已标记为完成' : '已取消完成标记');
  };

  const next = section ? getNextSection(section.id) : null;
  const prev = section ? getPrevSection(section.id) : null;

  const goNext = () => {
    if (next) navigate(`/lesson/${next.chapterId}/${next.id}`);
  };
  const goPrev = () => {
    if (prev) navigate(`/lesson/${prev.chapterId}/${prev.id}`);
  };

  if (!section || !chapter) {
    return (
      <div className="flex h-full items-center justify-center p-12">
        <div className="text-center">
          <h2 className="text-xl font-semibold">章节不存在</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            找不到该章节，请从左侧目录选择。
          </p>
          <Button className="mt-4" onClick={() => navigate('/')}>
            返回首页
          </Button>
        </div>
      </div>
    );
  }

  const completed = isCompleted(section.id);

  // 宽屏：左右可拖拽分栏；窄屏：上下堆叠
  const isWide = useMediaQuery('(min-width: 1024px)');

  const articleBody = (
    <>
      <div className="mb-4 flex items-center gap-2 text-xs text-muted-foreground">
        <BookOpen className="h-3.5 w-3.5" />
        <span>{chapter.title}</span>
      </div>
            <h1 className="text-2xl font-bold tracking-tight md:text-3xl">{section.title}</h1>

            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              <Badge variant="outline" className={cn(DIFFICULTY_COLOR[section.difficulty])}>
                <Flame className="mr-1 h-3 w-3" />
                {DIFFICULTY_LABEL[section.difficulty]}
              </Badge>
              <Badge variant="outline" className="border-border/40 text-muted-foreground">
                <Clock className="mr-1 h-3 w-3" />
                约 {section.estimatedMinutes} 分钟
              </Badge>
              <Button
                variant={completed ? 'default' : 'outline'}
                size="sm"
                onClick={handleToggleCompleted}
                className="gap-1.5"
              >
                {completed ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    已完成
                  </>
                ) : (
                  <>
                    <Circle className="h-4 w-4" />
                    标记完成
                  </>
                )}
              </Button>
            </div>

            {/* 本节主演示代码块 */}
            <LiveDemo
              code={section.demoCode}
              params={section.params}
              title={`主演示：${section.title}`}
              demoKey="hero"
              variant="hero"
              className="my-6"
            />

            <div className="prose-headings:font-semibold prose-headings:text-foreground prose-p:text-foreground/90 prose-p:leading-relaxed prose-strong:text-primary prose-code:rounded prose-code:bg-muted prose-code:px-1.5 prose-code:py-0.5 prose-code:text-xs prose-code:text-amber-300 prose-code:before:content-none prose-code:after:content-none prose-pre:bg-[#161b22] prose-pre:text-slate-200 prose-pre-code:text-slate-200 prose-pre-code:font-mono prose-pre:border prose-pre:border-border/40 prose-blockquote:border-l-primary prose-blockquote:bg-primary/5 prose-blockquote:py-2 prose-blockquote:pr-3 prose-blockquote:text-foreground/80 prose-table:w-full prose-th:bg-muted/30 prose-th:px-3 prose-th:py-2 prose-th:text-left prose-th:text-xs prose-td:px-3 prose-td:py-2 prose-td:text-sm prose-ul:pl-5 prose-li:my-1">
              <MarkdownContent content={section.content} />
            </div>

            <Separator className="my-8" />

            {/* 上下节导航 */}
            <div className="flex items-center justify-between gap-3 pb-4">
              <Button
                variant="outline"
                onClick={goPrev}
                disabled={!prev}
                className="flex-1 gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="truncate">{prev ? '上一节' : '已是第一节'}</span>
              </Button>
              <Button onClick={goNext} disabled={!next} className="flex-1 gap-1.5">
                <span className="truncate">{next ? '下一节' : '已是最后一节'}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
    </>
  );

  const previewPane = (
    <div className="flex h-full min-h-[360px] flex-col p-3">
      <ThreeIframeDemo
        code={preview?.code ?? ''}
        params={preview?.params}
        className="h-full"
      />
    </div>
  );

  return (
    <div className="h-[calc(100vh-3.5rem)]">
      {isWide ? (
        // 宽屏：左右分栏，可拖拽分隔条调整宽度
        <PanelGroup direction="horizontal" className="h-full">
          <Panel defaultSize={56} minSize={30}>
            <article className="h-full overflow-y-auto px-8 py-6">{articleBody}</article>
          </Panel>
          <PanelResizeHandle className="group relative w-1.5 bg-transparent transition-colors hover:bg-primary/30 data-[resize-handle-active]:bg-primary/60">
            <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-border/60 group-hover:bg-primary/50" />
          </PanelResizeHandle>
          <Panel defaultSize={44} minSize={22}>
            {previewPane}
          </Panel>
        </PanelGroup>
      ) : (
        // 窄屏：上下堆叠
        <div className="flex h-full flex-col">
          <article className="flex-1 overflow-y-auto px-5 py-6">{articleBody}</article>
          <div className="h-[45%] min-h-[320px] border-t border-border/40">{previewPane}</div>
        </div>
      )}
    </div>
  );
}
