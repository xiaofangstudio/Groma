import type { ReactNode } from 'react';

export interface PrimaryButtonProps {
  label: string;
  tone?: 'primary' | 'secondary';
  disabled?: boolean;
  icon?: ReactNode;
}

export function PrimaryButton({ label, tone = 'primary', disabled = false, icon }: PrimaryButtonProps) {
  return (
    <button className={`btn btn-${tone}`} disabled={disabled}>
      {icon}
      {label}
    </button>
  );
}
