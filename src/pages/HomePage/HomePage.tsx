import { useNavigate } from 'react-router-dom';
import { sum } from 'es-toolkit';
import {
  BookOpen,
  ChevronRight,
  Clock,
  Award,
  Zap,
  Cpu,
  Box,
  Sun,
  Shapes,
  Play,
  Sparkles,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { MOCK_CURRICULUM, getTotalSectionCount } from '@/data/curriculum';
import { useProgress } from '@/hooks/useProgress';

const ICON_MAP: Record<string, typeof Cpu> = {
  Cpu,
  Box,
  Sun,
  Shapes,
  Play,
  Sparkles,
};

const DIFFICULTY_LABEL: Record<number, string> = {
  1: '入门',
  2: '进阶',
  3: '挑战',
};

export default function HomePage() {
  const navigate = useNavigate();
  const { completedCount, percent, isCompleted, getLastSection } = useProgress();
  const total = getTotalSectionCount();
  const lastSection = getLastSection();
  const totalMinutes = sum(MOCK_CURRICULUM.flatMap(ch => ch.sections).map(s => s.estimatedMinutes));

  const handleContinue = () => {
    if (lastSection) {
      navigate(`/lesson/${lastSection.chapterId}/${lastSection.id}`);
    }
  };

  return (
    <div className="space-y-8 p-6 lg:p-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-border/40 bg-gradient-to-br from-primary/10 via-background to-card p-8 md:p-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(249_115_22_0.10),transparent_50%)]" />
        <div className="relative max-w-2xl space-y-4">
          <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
            <Cpu className="mr-1 h-3 w-3" />
            从底层原理讲起
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
            Three.js <span className="bg-gradient-to-r from-primary to-amber-300 bg-clip-text text-transparent">学堂</span>
          </h1>
          <p className="text-base text-muted-foreground md:text-lg">
            从 WebGL 渲染管线到 Three.js 封装，每一节都有
            <span className="text-primary"> 可交互 3D 演示</span>
            和 <span className="text-accent-foreground">可编辑代码</span>
            。边看边改，真正理解 3D 图形编程的本质。
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button size="lg" onClick={handleContinue} className="gap-2">
              {completedCount > 0 ? '继续学习' : '开始学习'}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Button size="lg" variant="outline" onClick={() => navigate('/lesson/ch01/ch01-sec01')}>
              从第一章开始
            </Button>
          </div>
          <div className="flex flex-wrap gap-6 pt-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-primary" />
              <span>{MOCK_CURRICULUM.length} 章 / {total} 节</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-accent-foreground" />
              <span>约 {totalMinutes} 分钟</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-amber-400" />
              <span>从入门到实战</span>
            </div>
          </div>
        </div>

        {/* 进度环 */}
        {completedCount > 0 && (
          <div className="relative mt-6 flex items-center gap-4 rounded-xl border border-border/40 bg-card/60 p-4 backdrop-blur md:mt-0 md:absolute md:right-8 md:top-1/2 md:-translate-y-1/2 md:w-64 md:flex-col md:items-start">
            <div className="flex h-16 w-16 items-center justify-center">
              <div className="relative h-full w-full">
                <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                  <circle
                    cx="18"
                    cy="18"
                    r="15.915"
                    fill="none"
                    stroke="hsl(var(--muted))"
                    strokeWidth="3"
                  />
                  <circle
                    cx="18"
                    cy="18"
                    r="15.915"
                    fill="none"
                    stroke="url(#progressGradient)"
                    strokeWidth="3"
                    strokeDasharray={`${percent}, 100`}
                    strokeLinecap="round"
                  />
                  <defs>
                    <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#f97316" />
                      <stop offset="100%" stopColor="#fbbf24" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-sm font-bold">
                  {percent}%
                </div>
              </div>
            </div>
            <div className="space-y-1">
              <div className="text-sm font-medium">学习进度</div>
              <div className="text-xs text-muted-foreground">
                已完成 {completedCount} / {total} 节
              </div>
            </div>
          </div>
        )}
      </section>

      {/* 章节列表 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">课程章节</h2>
          <span className="text-sm text-muted-foreground">从 WebGL 原生 → Three.js → 实战项目</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {MOCK_CURRICULUM.map((chapter, idx) => {
            const Icon = ICON_MAP[chapter.icon] || BookOpen;
            const chDone = chapter.sections.filter(s => isCompleted(s.id)).length;
            const chTotal = chapter.sections.length;
            const firstSection = chapter.sections[0];
            return (
              <Card
                key={chapter.id}
                className="group cursor-pointer border-border/40 bg-card/40 transition-all hover:border-primary/30 hover:shadow-md hover:shadow-primary/5"
                onClick={() =>
                  firstSection && navigate(`/lesson/${chapter.id}/${firstSection.id}`)
                }
              >
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/15 text-primary">
                      <Icon className="h-5 w-5" />
                    </div>
                    <Badge variant="outline" className="text-[10px]">
                      第 {idx + 1} 章
                    </Badge>
                  </div>
                  <CardTitle className="text-base">{chapter.title}</CardTitle>
                  <CardDescription className="text-xs">{chapter.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 pt-0">
                  <div className="space-y-1.5">
                    {chapter.sections.slice(0, 3).map(section => (
                      <div
                        key={section.id}
                        className="flex items-center gap-2 text-xs text-muted-foreground"
                      >
                        {isCompleted(section.id) ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <div className="h-3.5 w-3.5 rounded-full border border-border" />
                        )}
                        <span className="truncate">{section.title}</span>
                      </div>
                    ))}
                    {chapter.sections.length > 3 && (
                      <div className="text-xs text-muted-foreground/70">
                        还有 {chapter.sections.length - 3} 节...
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between border-t border-border/40 pt-3">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{chDone}/{chTotal} 完成</span>
                      <span>·</span>
                      <span>{chapter.sections.reduce((acc, s) => acc + s.estimatedMinutes, 0)} 分钟</span>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 学习亮点 */}
      <section className="grid gap-4 md:grid-cols-3">
        <Card className="border-border/40 bg-card/40">
          <CardHeader>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Cpu className="h-5 w-5" />
            </div>
            <CardTitle className="text-base">从底层讲起</CardTitle>
            <CardDescription className="text-xs">
              先讲 WebGL 原生管线，再讲 Three.js 封装。知其然更知其所以然，遇到问题能自己定位。
            </CardDescription>
          </CardHeader>
        </Card>
        <Card className="border-border/40 bg-card/40">
          <CardHeader>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent/60 text-accent-foreground">
              <Play className="h-5 w-5" />
            </div>
            <CardTitle className="text-base">交互式演示</CardTitle>
            <CardDescription className="text-xs">
              每节都有可旋转缩放的 3D 场景，鼠标拖动、滚轮缩放，用直观的方式建立空间感。
            </CardDescription>
          </CardHeader>
        </Card>
        <Card className="border-border/40 bg-card/40">
          <CardHeader>
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
              <Award className="h-5 w-5" />
            </div>
            <CardTitle className="text-base">可编辑代码</CardTitle>
            <CardDescription className="text-xs">
              示例代码可以直接修改，运行后实时看到效果。通过动手实验加深理解，比纯阅读高效得多。
            </CardDescription>
          </CardHeader>
        </Card>
      </section>
    </div>
  );
}
