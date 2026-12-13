import React from "react";
import { AlertCircle, Loader2, Inbox } from "lucide-react";
import { Card } from "./Card";
import { Button } from "./Button";

export function LoadingState({ message = "Loading...", detail, children }) {
  return (
    <Card className="p-8 text-center">
      <Loader2 className="w-6 h-6 animate-spin text-blue-500 mx-auto mb-3" aria-hidden="true" />
      <p className="text-sm font-medium text-neutral-200">{message}</p>
      {detail && <p className="text-xs text-neutral-400 mt-1">{detail}</p>}
      {children}
    </Card>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <Card className="p-10 text-center">
      <div className="w-10 h-10 rounded-lg bg-neutral-800 border border-neutral-700 flex items-center justify-center mx-auto mb-3">
        <Icon className="w-5 h-5 text-neutral-400" aria-hidden="true" />
      </div>
      <p className="text-sm font-medium text-neutral-200">{title}</p>
      {description && <p className="text-xs text-neutral-400 mt-1 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

export function ErrorBanner({ title = "Request failed", message, onRetry }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-3 p-4 rounded-xl bg-red-950/40 border border-red-800/60"
    >
      <AlertCircle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-red-300">{title}</p>
        <p className="text-xs text-red-200/80 mt-0.5">{message}</p>
      </div>
      {onRetry && (
        <Button variant="ghost" size="sm" onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}
