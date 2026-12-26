"use client";

import { useState, type ReactNode } from "react";
import { FieldError } from "@/components/feedback/field-error";
import { PasswordVisibilityToggle } from "@/components/forms/password-visibility-toggle";

export function AuthField({
  label,
  labelAction,
  name,
  type = "text",
  placeholder,
  autoComplete,
  required = false,
  minLength,
  value,
  onChange,
  error,
}: {
  label: string;
  labelAction?: ReactNode;
  name: string;
  type?: "text" | "email" | "tel" | "password";
  placeholder?: string;
  autoComplete?: string;
  required?: boolean;
  minLength?: number;
  value?: string;
  onChange?: (value: string) => void;
  error?: string;
}) {
  const [passwordVisible, setPasswordVisible] = useState(false);
  const isPassword = type === "password";
  const errorId = `${name}-error`;

  return (
    <div className="block">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          htmlFor={name}
          className="block text-[11px] font-semibold tracking-[0.18em] text-muted-foreground uppercase"
        >
          {label}
        </label>
        {labelAction}
      </div>
      <div className="relative">
        <input
          id={name}
          name={name}
          type={isPassword && passwordVisible ? "text" : type}
          value={value}
          onChange={
            onChange
              ? (event) => onChange(event.target.value)
              : undefined
          }
          placeholder={placeholder}
          autoComplete={autoComplete}
          required={required}
          minLength={minLength}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={`h-11 w-full rounded-lg bg-input px-4 text-sm text-foreground transition-colors placeholder:text-muted-foreground/60 focus-visible:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:outline-none ${
            isPassword ? "pr-12" : ""
          } ${
            error
              ? "border-destructive focus-visible:ring-destructive"
              : "border-border"
          }`}
        />
        {isPassword ? (
          <PasswordVisibilityToggle
            visible={passwordVisible}
            onToggle={() => setPasswordVisible((visible) => !visible)}
            controlsId={name}
            label={label}
          />
        ) : null}
      </div>
      {error ? <FieldError id={errorId}>{error}</FieldError> : null}
    </div>
  );
}
