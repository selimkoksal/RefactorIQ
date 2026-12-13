import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Spinner } from '../Spinner/Spinner';
import { buttonClassName, buttonIconClassName, type ButtonSize, type ButtonVariant } from './buttonClassName';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual weight. Use one `primary` per view; `danger` for destructive actions. Default: secondary. */
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner in place of the icon and disables the button while an operation runs. */
  loading?: boolean;
  /** Leading icon (a lucide-react element). */
  icon?: ReactNode;
  fullWidth?: boolean;
  testId?: string;
}

export function Button({
  variant,
  size,
  loading = false,
  icon,
  fullWidth,
  testId,
  className,
  type = 'button',
  disabled,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      {...rest}
      type={type}
      className={buttonClassName({ variant, size, fullWidth, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-testid={testId}
    >
      {loading ? (
        <Spinner size="sm" decorative />
      ) : (
        icon && (
          <span className={buttonIconClassName} aria-hidden="true">
            {icon}
          </span>
        )
      )}
      {children}
    </button>
  );
}
