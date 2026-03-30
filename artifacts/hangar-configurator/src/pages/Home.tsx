import React from 'react';
import { HangarScene } from '@/components/scene/HangarScene';
import { ControlPanel } from '@/components/panels/ControlPanel';
import { TopToolbar } from '@/components/toolbar/TopToolbar';
import { TrussDetailView } from '@/components/truss/TrussDetailView';
import { useHangarStore } from '@/store/useHangarStore';

export default function Home() {
  const theme = useHangarStore((state) => state.theme);

  React.useEffect(() => {
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [theme]);

  return (
    <div className="min-h-screen w-full flex flex-col overflow-hidden bg-background text-foreground">
      <TopToolbar />
      <main className="flex-1 flex relative overflow-hidden">
        <ControlPanel />
        <div className="flex-1 relative overflow-hidden">
          <HangarScene />
          <TrussDetailView />
        </div>
      </main>
    </div>
  );
}
