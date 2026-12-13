import type { ReactNode } from 'react';
import { Link, type To } from 'react-router';
import { buttonClassName, buttonIconClassName, type ButtonSize, type ButtonVariant } from './buttonClassName';

export interface LinkButtonProps {
  /** In-app destination (use the helpers in app/paths.ts). */
  to: To;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: ReactNode;
  fullWidth?: boolean;
  className?: string;
  testId?: string;
  children: ReactNode;
}

/** A router link that looks like a Button — for navigation, so it stays a real <a>. */
export function LinkButton({ to, variant, size, icon, fullWidth, className, testId, children }: LinkButtonProps) {
  return (
    <Link to={to} className={buttonClassName({ variant, size, fullWidth, className })} data-testid={testId}>
      {icon && (
        <span className={buttonIconClassName} aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </Link>
  );
}
