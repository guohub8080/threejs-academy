import { SidebarTrigger } from '@/components/ui/sidebar';
import { Github, BookOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function Header() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center justify-between border-b border-border/40 bg-background/80 px-4 backdrop-blur-md">
      <div className="flex items-center gap-3">
        <SidebarTrigger className="md:hidden" />
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-xs font-bold text-primary-foreground shadow-[0_0_0_1px_hsl(24_90%_55%/0.4)]">
            3D
          </div>
          <span className="hidden text-sm font-semibold sm:inline">Three.js 学堂</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="ghost" className="hidden gap-2 h-8 md:flex">
          <BookOpen className="h-4 w-4" />
          <span className="text-xs">文档</span>
        </Button>
        <Button size="sm" variant="ghost" className="hidden gap-2 h-8 md:flex">
          <Github className="h-4 w-4" />
          <span className="text-xs">源码</span>
        </Button>
      </div>
    </header>
  );
}
