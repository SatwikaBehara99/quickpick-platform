import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-brand text-white hover:bg-brand-hover active:scale-[0.99] shadow-sm focus-visible:ring-brand/40',
  secondary:
    'border border-border-strong bg-surface-muted text-fg hover:bg-surface active:scale-[0.99] shadow-sm focus-visible:ring-brand/30',
  outline:
    'border border-border-strong bg-surface text-fg hover:bg-surface-muted active:scale-[0.99] shadow-sm focus-visible:ring-brand/30',
  ghost:
    'border border-transparent text-fg-secondary hover:border-border hover:bg-surface-muted hover:text-fg focus-visible:ring-brand/30',
  danger:
    'border border-transparent bg-rose-600 text-white hover:bg-rose-700 active:scale-[0.99] shadow-sm focus-visible:ring-rose-500/40',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-12 px-5 text-sm rounded-xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-semibold transition duration-150 focus:outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}
