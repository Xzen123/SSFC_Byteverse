import React from "react";
import { AlertCircle } from "lucide-react";

const BASE_INPUT =
  "field-input w-full rounded-lg bg-neutral-950 border border-neutral-800 px-3.5 py-2.5 text-sm text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-blue-500 transition-colors disabled:opacity-50";

export function Field({ id, label, hint, errorText, children, className = "" }) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      {label && (
        <label htmlFor={id} className="block text-xs font-medium text-neutral-300">
          {label}
        </label>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-xs text-neutral-400">
          {hint}
        </p>
      )}
      {children}
      {errorText && (
        <p id={`${id}-error`} className="field-error-msg items-center gap-1.5 text-xs text-red-400 pt-0.5">
          <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" aria-hidden="true" />
          <span>{errorText}</span>
        </p>
      )}
    </div>
  );
}

export const Input = React.forwardRef(function Input(
  { className = "", hasIcon = false, hasTrailing = false, ...props },
  ref
) {
  return (
    <input
      ref={ref}
      className={`${BASE_INPUT} ${hasIcon ? "pl-10" : ""} ${hasTrailing ? "pr-10" : ""} ${className}`}
      {...props}
    />
  );
});

export function Textarea({ className = "", ...props }) {
  return <textarea className={`${BASE_INPUT} resize-none ${className}`} {...props} />;
}
