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
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { MOCK_CURRICULUM } from '@/data/curriculum';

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
  const totalMinutes = sum(MOCK_CURRICULUM.flatMap(ch => ch.sections).map(s => s.estimatedMinutes));

  return (
    <div className="space-y-8 p-6 lg:p-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-border/40 bg-card p-8 md:p-12">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(249_115_22_0.05),transparent_50%)]" />
        <div className="relative max-w-2xl space-y-4">
          <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">
            <Cpu className="mr-1 h-3 w-3" />
            从底层原理讲起
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight md:text-5xl">
            Three.js <span className="bg-gradient-to-r from-primary to-warning bg-clip-text text-transparent">学堂</span>
          </h1>
          <p className="text-base text-muted-foreground md:text-lg">
            从 WebGL 渲染管线到 Three.js 封装，每一节都有
            <span className="text-primary"> 可交互 3D 演示</span>
            和 <span className="text-accent-foreground">可编辑代码</span>
            。边看边改，真正理解 3D 图形编程的本质。
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button size="lg" onClick={() => navigate('/lesson/ch00/ch00-sec01')} className="gap-2">
              开始阅读
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex flex-wrap gap-6 pt-4 text-sm text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <BookOpen className="h-4 w-4 text-primary" />
              <span>{MOCK_CURRICULUM.length} 章</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-accent-foreground" />
              <span>约 {totalMinutes} 分钟</span>
            </div>
            <div className="flex items-center gap-1.5">
              <Zap className="h-4 w-4 text-warning" />
              <span>从入门到实战</span>
            </div>
          </div>
        </div>

      </section>

      {/* 章节列表 */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">手册目录</h2>
          <span className="text-sm text-muted-foreground">从 WebGL 原生 → Three.js → 实战项目</span>
        </div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {MOCK_CURRICULUM.map((chapter, idx) => {
            const Icon = ICON_MAP[chapter.icon] || BookOpen;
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
                        <span className="text-border">·</span>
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
                      <span>{chapter.sections.length} 节 · {chapter.sections.reduce((acc, s) => acc + s.estimatedMinutes, 0)} 分钟</span>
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
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning/10 text-warning">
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
