import React from 'react';
import { GeometrySection, FrameSection, TrussSection, PurlinsSection, EnclosureSection, OpeningsSection, SteelSection, ProposalSection, CommercialSection, KpLabelsSection, FoundationParamsSection, TechSpecsSection, EquipmentSpecsSection, FrameSpecsSection, ConditionsSection } from './ControlSections';
import { Input, Label } from '@/components/ui/core';
import { useHangarStore } from '@/store/useHangarStore';

export function ControlPanel() {
  const { projectName, updateProjectInfo } = useHangarStore();

  return (
    <div className="w-80 h-full bg-card/80 backdrop-blur-xl border-r border-border flex flex-col relative z-10 pointer-events-auto shadow-2xl overflow-hidden">
      <div className="p-4 border-b border-border bg-card/50 flex-shrink-0">
        <Label className="mb-1 block text-xs uppercase tracking-wider text-muted-foreground">Проект</Label>
        <Input
          value={projectName}
          onChange={(e) => updateProjectInfo({ projectName: e.target.value })}
          className="font-bold text-base h-10 bg-background/50"
        />
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 custom-scrollbar">
        <GeometrySection />
        <FrameSection />
        <TrussSection />
        <PurlinsSection />
        <EnclosureSection />
        <CommercialSection />
        <KpLabelsSection />
        <FoundationParamsSection />
        <TechSpecsSection />
        <EquipmentSpecsSection />
        <FrameSpecsSection />
        <ConditionsSection />
        <OpeningsSection />
        <SteelSection />
        <ProposalSection />
      </div>
    </div>
  );
}
