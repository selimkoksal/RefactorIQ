import { useId, type InputHTMLAttributes } from 'react';
import { cx } from '../../../utils/cx';
import styles from '../Field/Field.module.css';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> {
  /** Always required for accessibility; hide it visually with `hideLabel`. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Validation message; marks the input invalid and is announced to screen readers. */
  error?: string;
  /** Helper text under the input. */
  hint?: string;
  hideLabel?: boolean;
  testId?: string;
}

/** A labelled single-line input (text, email, password, search, ...). */
export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  hideLabel = false,
  testId,
  id,
  className,
  required,
  type = 'text',
  ...rest
}: TextFieldProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = cx(hint && hintId, error && errorId) || undefined;

  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={inputId} className={cx(styles.label, hideLabel && 'sr-only')}>
        {label}
        {required && (
          <span className={styles.required} aria-hidden="true">
            *
          </span>
        )}
      </label>
      <input
        {...rest}
        id={inputId}
        type={type}
        className={styles.control}
        value={value}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value)}
        data-testid={testId}
      />
      {hint && (
        <p id={hintId} className={styles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={styles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
