import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';

import { Dock, DockItem } from '@/ui/Dock';

/** The four tabs, with the same dock at the bottom on Android and on the web. */
export default function TabsLayout() {
  return (
    <Tabs>
      {/* By default it grows with its content, and then nothing inside scrolls. */}
      <TabSlot style={{ flexShrink: 1, flexBasis: 0 }} />
      <TabList asChild>
        <Dock>
          <TabTrigger name="index" href="/" asChild>
            <DockItem label="Início" icon="home" />
          </TabTrigger>
          <TabTrigger name="history" href="/history" asChild>
            <DockItem label="Histórico" icon="clock" />
          </TabTrigger>
          <TabTrigger name="exercises" href="/exercises" asChild>
            <DockItem label="Exercícios" icon="dumbbell" />
          </TabTrigger>
          <TabTrigger name="ranks" href="/ranks" asChild>
            <DockItem label="Ranks" icon="trophy" />
          </TabTrigger>
        </Dock>
      </TabList>
    </Tabs>
  );
}
