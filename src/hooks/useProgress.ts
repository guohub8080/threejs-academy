import { useState, useEffect, useCallback } from 'react';
import { isNumber } from 'es-toolkit';
import { MOCK_CURRICULUM, getTotalSectionCount, type ISection } from '@/data/curriculum';

const STORAGE_KEY = 'threelearn_progress';

export interface ProgressData {
  completedSections: string[];
  lastSectionId: string;
  lastVisitTime: number;
}

const defaultProgress: ProgressData = {
  completedSections: [],
  lastSectionId: MOCK_CURRICULUM[0]?.sections[0]?.id ?? 'ch01-sec01',
  lastVisitTime: Date.now(),
};

function readProgress(): ProgressData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultProgress;
    const parsed = JSON.parse(raw) as Partial<ProgressData>;
    return {
      completedSections: Array.isArray(parsed.completedSections) ? parsed.completedSections : [],
      lastSectionId: parsed.lastSectionId || defaultProgress.lastSectionId,
      lastVisitTime: isNumber(parsed.lastVisitTime) ? parsed.lastVisitTime : Date.now(),
    };
  } catch {
    return defaultProgress;
  }
}

function writeProgress(p: ProgressData) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    // ignore
  }
}

export function useProgress() {
  const [progress, setProgress] = useState<ProgressData>(defaultProgress);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setProgress(readProgress());
    setLoaded(true);
  }, []);

  const total = getTotalSectionCount();
  const completedCount = progress.completedSections.length;
  const percent = total > 0 ? Math.round((completedCount / total) * 100) : 0;

  const isCompleted = useCallback(
    (sectionId: string) => progress.completedSections.includes(sectionId),
    [progress.completedSections],
  );

  const toggleCompleted = useCallback((sectionId: string) => {
    setProgress(prev => {
      const exists = prev.completedSections.includes(sectionId);
      const next = {
        ...prev,
        completedSections: exists
          ? prev.completedSections.filter(id => id !== sectionId)
          : [...prev.completedSections, sectionId],
        lastSectionId: sectionId,
        lastVisitTime: Date.now(),
      };
      writeProgress(next);
      return next;
    });
  }, []);

  const markVisited = useCallback((sectionId: string) => {
    setProgress(prev => {
      if (prev.lastSectionId === sectionId) return prev;
      const next = { ...prev, lastSectionId: sectionId, lastVisitTime: Date.now() };
      writeProgress(next);
      return next;
    });
  }, []);

  const getLastSection = useCallback((): ISection | null => {
    for (const ch of MOCK_CURRICULUM) {
      const s = ch.sections.find(x => x.id === progress.lastSectionId);
      if (s) return s;
    }
    return MOCK_CURRICULUM[0]?.sections[0] ?? null;
  }, [progress.lastSectionId]);

  return {
    progress,
    loaded,
    total,
    completedCount,
    percent,
    isCompleted,
    toggleCompleted,
    markVisited,
    getLastSection,
  };
}
