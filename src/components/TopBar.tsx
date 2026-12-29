import { ActiveView } from '../types/roadmap';

interface TopBarProps {
  activeView: ActiveView;
  hasActiveBlueprint: boolean;
  onSelectView: (view: ActiveView) => void;
  onOpenProfessionStudio: () => void;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: 'roadmap', label: 'Roadmap' },
  { id: 'resources', label: 'Resources' },
  { id: 'principles', label: 'Principles' },
];

export function TopBar({
  activeView,
  hasActiveBlueprint,
  onSelectView,
  onOpenProfessionStudio,
}: TopBarProps) {
  const visibleNavItems = hasActiveBlueprint
    ? NAV_ITEMS
    : [
        { id: 'roadmap' as ActiveView, label: 'Builder' },
        { id: 'principles' as ActiveView, label: 'Principles' },
      ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-hairline">
      <div className="max-w-[1320px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onSelectView('roadmap')}
          className="font-serif text-[22px] font-semibold tracking-tight text-ink hover:text-lapis transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Canon
        </button>

        <nav
          aria-label="Primary sections"
          className="hidden md:flex items-center gap-7"
        >
          {visibleNavItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'text-lapis'
                    : 'text-ink-secondary hover:text-ink'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-lapis"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          {hasActiveBlueprint ? (
            <button
              type="button"
              onClick={onOpenProfessionStudio}
              className="px-4 py-2 text-sm font-medium text-white bg-lapis hover:bg-lapis-hover rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Blueprints
            </button>
          ) : (
            <span className="text-xs font-mono text-ink-muted whitespace-nowrap shrink-0">
              Mastery Roadmaps
            </span>
          )}
        </div>
      </div>

      {/* Compact mobile section strip */}
      <nav
        aria-label="Mobile sections"
        className="flex md:hidden items-center gap-5 overflow-x-auto px-5 border-t border-hairline bg-white"
      >
        {visibleNavItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`py-2.5 text-xs font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-lapis text-lapis'
                  : 'border-transparent text-ink-secondary'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
