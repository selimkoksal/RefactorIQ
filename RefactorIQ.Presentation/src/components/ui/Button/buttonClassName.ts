import { cx } from '../../../utils/cx';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md';

export interface ButtonStyleOptions {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  className?: string;
}

/** Class list shared by <Button> and <LinkButton>, so both look identical. */
export function buttonClassName({ variant = 'secondary', size = 'md', fullWidth = false, className }: ButtonStyleOptions = {}): string {
  return cx(styles.button, styles[variant], size === 'sm' && styles.sm, fullWidth && styles.fullWidth, className);
}

export const buttonIconClassName = styles.icon;
