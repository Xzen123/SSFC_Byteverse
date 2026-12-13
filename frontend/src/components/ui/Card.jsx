import React from "react";

export function Card({ children, className = "", ...props }) {
  return (
    <div
      className={`bg-neutral-900 border border-neutral-800 rounded-xl ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, icon: Icon, action, className = "" }) {
  return (
    <div className={`flex items-center justify-between gap-4 px-6 py-4 border-b border-neutral-800 ${className}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        {Icon && <Icon className="w-4 h-4 text-neutral-400 flex-shrink-0" aria-hidden="true" />}
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-neutral-100 truncate">{title}</h3>
          {subtitle && <p className="text-xs text-neutral-400 truncate mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="flex items-center gap-2 flex-shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ children, className = "" }) {
  return <div className={`p-6 ${className}`}>{children}</div>;
}
