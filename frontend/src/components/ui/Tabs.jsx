import React from "react";

export function Tabs({ tabs, activeTab, onChange, label = "Sections" }) {
  const handleKeyDown = (e, idx) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") {
      return;
    }
    e.preventDefault();
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    if (e.key === "Home") nextIdx = 0;
    if (e.key === "End") nextIdx = tabs.length - 1;
    onChange(tabs[nextIdx].id);
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex items-center gap-1 overflow-x-auto border-b border-neutral-800"
    >
      {tabs.map(({ id, label: tabLabel, icon: Icon, count }, idx) => {
        const selected = activeTab === id;
        return (
          <button
            key={id}
            id={`tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap flex-none transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${
              selected ? "text-neutral-100" : "text-neutral-400 hover:text-neutral-200"
            }`}
          >
            {Icon && <Icon className="w-4 h-4" aria-hidden="true" />}
            <span>{tabLabel}</span>
            {count !== undefined && count > 0 && (
              <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-neutral-800 text-neutral-300">
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
