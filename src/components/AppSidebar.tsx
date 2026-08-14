import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
} from '@/components/ui/sidebar';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { MOCK_CURRICULUM, getTotalSectionCount } from '@/data/curriculum';
import {
  Home,
  Sigma,
  BookOpen,
  Box,
  Sun,
  Shapes,
  Play,
  Sparkles,
  Cpu,
  ChevronRight,
  CheckCircle2,
  Circle,
  Wand2,
  Palette,
} from 'lucide-react';
import { useProgress } from '@/hooks/useProgress';
import { cn } from '@/lib/utils';

const ICON_MAP: Record<string, typeof Home> = {
  Sigma,
  Cpu,
  Box,
  Sun,
  Shapes,
  Play,
  Sparkles,
  Wand2,
  Palette,
};

export default function AppSidebar() {
  const location = useLocation();
  const { isCompleted, completedCount, total } = useProgress();

  const isLessonPath = location.pathname.startsWith('/lesson/');
  const currentChapterId = isLessonPath ? location.pathname.split('/')[2] : null;
  const [openChapters, setOpenChapters] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    MOCK_CURRICULUM.forEach((ch, i) => {
      initial[ch.id] = i === 0; // 默认展开第一章
    });
    return initial;
  });

  const toggleChapter = (id: string) => {
    setOpenChapters(prev => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border">
      <SidebarHeader className="border-b border-sidebar-border">
        <div className="flex items-center gap-2 px-2 py-3 group-data-[state=collapsed]:px-0 group-data-[state=collapsed]:justify-center">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-sm font-bold text-primary-foreground shadow-[0_0_0_1px_hsl(24_90%_55%/0.4)]">
            3D
          </div>
          <div className="flex-1 min-w-0 group-data-[state=collapsed]:hidden">
            <div className="text-sm font-semibold truncate">Three.js 学堂</div>
            <div className="text-[11px] text-muted-foreground truncate">从底层到实战</div>
          </div>
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="p-2">
          <SidebarMenu>
            {/* 首页 */}
            <SidebarMenuItem>
              <SidebarMenuButton asChild tooltip="课程首页" isActive={location.pathname === '/'}>
                <NavLink to="/" end className="flex items-center gap-2">
                  <Home className="size-4 shrink-0" />
                  <span className="group-data-[state=collapsed]:hidden">课程首页</span>
                </NavLink>
              </SidebarMenuButton>
            </SidebarMenuItem>

            {/* 学习进度摘要 */}
            <SidebarMenuItem className="group-data-[state=collapsed]:hidden">
              <div className="px-2 py-3">
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">学习进度</span>
                  <span className="font-medium text-foreground">
                    {completedCount}/{total}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${(completedCount / total) * 100}%` }}
                  />
                </div>
              </div>
            </SidebarMenuItem>

            {/* 章节列表 */}
            {MOCK_CURRICULUM.map(chapter => {
              const Icon = ICON_MAP[chapter.icon] || BookOpen;
              const isActive = currentChapterId === chapter.id;
              const isOpen = openChapters[chapter.id] || isActive;
              return (
                <Collapsible
                  key={chapter.id}
                  open={isOpen}
                  onOpenChange={() => toggleChapter(chapter.id)}
                  className="group-data-[state=collapsed]:hidden"
                >
                  <SidebarMenuItem>
                    <CollapsibleTrigger asChild>
                      <SidebarMenuButton
                        isActive={isActive}
                        className="w-full cursor-pointer"
                      >
                        <Icon className="size-4 shrink-0" />
                        <span className="flex-1 truncate text-left text-xs font-medium">
                          {chapter.title}
                        </span>
                        <ChevronRight
                          className={cn(
                            'h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform',
                            isOpen && 'rotate-90',
                          )}
                        />
                      </SidebarMenuButton>
                    </CollapsibleTrigger>
                  </SidebarMenuItem>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {chapter.sections.map(section => {
                        const sectionPath = `/lesson/${chapter.id}/${section.id}`;
                        const active = location.pathname === sectionPath;
                        const done = isCompleted(section.id);
                        return (
                          <SidebarMenuSubItem key={section.id}>
                            <SidebarMenuSubButton asChild isActive={active}>
                              <NavLink
                                to={sectionPath}
                                className={cn(
                                  'flex w-full items-center gap-2 text-xs',
                                  active && 'font-medium',
                                )}
                              >
                                {done ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-success" />
                                ) : (
                                  <Circle className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50" />
                                )}
                                <span className="truncate">{section.title}</span>
                              </NavLink>
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        );
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </Collapsible>
              );
            })}

            {/* 折叠态只显示章节图标 */}
            {MOCK_CURRICULUM.map(chapter => {
              const Icon = ICON_MAP[chapter.icon] || BookOpen;
              const firstSection = chapter.sections[0];
              if (!firstSection) return null;
              const path = `/lesson/${chapter.id}/${firstSection.id}`;
              return (
                <SidebarMenuItem
                  key={`${chapter.id}-icon`}
                  className="hidden group-data-[state=collapsed]:block"
                >
                  <SidebarMenuButton
                    asChild
                    tooltip={chapter.title}
                    isActive={currentChapterId === chapter.id}
                  >
                    <NavLink to={path} className="flex items-center justify-center">
                      <Icon className="size-4 shrink-0" />
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              );
            })}
          </SidebarMenu>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}
