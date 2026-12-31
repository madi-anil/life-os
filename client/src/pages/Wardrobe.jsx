import { useState } from 'react';
import { BarChart3, CalendarDays, Dices, Lock, Luggage, Shirt } from 'lucide-react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/primitives.jsx';
import { ErrorState, ListPageSkeleton } from '../components/states/States.jsx';
import { ClosetTab } from '../components/wardrobe/ClosetTab.jsx';
import { DressMeTab } from '../components/wardrobe/DressMeTab.jsx';
import { PlannerTab } from '../components/wardrobe/PlannerTab.jsx';
import { TripPackerTab } from '../components/wardrobe/TripPackerTab.jsx';
import { InsightsTab } from '../components/wardrobe/InsightsTab.jsx';
import { useWardrobeItems, useWardrobeOutfits } from '../hooks/useWardrobeQueries.js';

const WARDROBE_TABS = [
  { value: 'closet', label: 'Closet', icon: Shirt },
  { value: 'dress-me', label: 'Dress Me', icon: Dices },
  { value: 'planner', label: 'Planner', icon: CalendarDays },
  { value: 'packer', label: 'Trip Packer', icon: Luggage },
  { value: 'insights', label: 'Insights', icon: BarChart3 },
];

export default function Wardrobe({ user }) {
  const [activeTab, setActiveTab] = useState('closet');
  const [lockedItemSeed, setLockedItemSeed] = useState(null);

  const itemsQuery = useWardrobeItems();
  const outfitsQuery = useWardrobeOutfits();

  const items = itemsQuery.data?.items || [];
  const outfits = outfitsQuery.data?.outfits || [];

  function handleStyleItem(itemId) {
    setLockedItemSeed(itemId);
    setActiveTab('dress-me');
  }

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-5 pb-6">
      <header className="frosted-card flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--text)]">
            Private Wardrobe
          </h1>
          <p className="mt-1 text-sm text-[var(--text-muted)]">
            On-device closet — private to you.
          </p>
        </div>

        <div className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-full border border-[var(--glass-border)] glass-anchor bg-[var(--glass-anchor-bg)] px-3.5 text-xs font-medium text-[var(--text-muted)]">
          <Lock className="h-3.5 w-3.5 text-[var(--leaf-text)]" aria-hidden="true" />
          <span>
            100% private • {items.length} {items.length === 1 ? 'piece' : 'pieces'}
          </span>
        </div>
      </header>

      {itemsQuery.isLoading ? (
        <ListPageSkeleton rows={6} />
      ) : itemsQuery.isError ? (
        <ErrorState
          message={itemsQuery.error?.message || 'Could not load your private wardrobe.'}
          onRetry={() => {
            itemsQuery.refetch();
            outfitsQuery.refetch();
          }}
        />
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-5">
          <div className="w-full max-w-full overflow-x-auto pb-1">
            <TabsList
              aria-label="Wardrobe sections"
              className="flex w-max min-w-full flex-nowrap sm:inline-flex sm:w-auto sm:flex-wrap"
            >
              {WARDROBE_TABS.map((tab) => {
                const Icon = tab.icon;
                return (
                  <TabsTrigger
                    key={tab.value}
                    value={tab.value}
                    className="gap-1.5 whitespace-nowrap px-3.5"
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </div>

          <TabsContent value="closet" className="focus-visible:outline-none">
            <ClosetTab user={user} items={items} />
          </TabsContent>

          <TabsContent value="dress-me" className="focus-visible:outline-none">
            <DressMeTab
              user={user}
              items={items}
              outfits={outfits}
              lockedItemSeed={lockedItemSeed}
              onClearLockedSeed={() => setLockedItemSeed(null)}
            />
          </TabsContent>

          <TabsContent value="planner" className="focus-visible:outline-none">
            <PlannerTab user={user} items={items} outfits={outfits} />
          </TabsContent>

          <TabsContent value="packer" className="focus-visible:outline-none">
            <TripPackerTab user={user} items={items} />
          </TabsContent>

          <TabsContent value="insights" className="focus-visible:outline-none">
            <InsightsTab user={user} items={items} onStyleItem={handleStyleItem} />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
