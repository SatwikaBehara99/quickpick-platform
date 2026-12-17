import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
}

export function Card({
  elevated = false,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-border transition-colors ${
        elevated ? 'bg-elevated shadow-soft' : 'bg-surface shadow-soft'
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
