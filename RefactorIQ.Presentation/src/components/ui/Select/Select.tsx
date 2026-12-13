import { useId } from 'react';
import { cx } from '../../../utils/cx';
import styles from '../Field/Field.module.css';

export interface SelectOption<T extends string = string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export interface SelectProps<T extends string = string> {
  /** Always required for accessibility; hide it visually with `hideLabel`. */
  label: string;
  value: T;
  options: ReadonlyArray<SelectOption<T>>;
  onChange: (value: T) => void;
  hideLabel?: boolean;
  disabled?: boolean;
  name?: string;
  id?: string;
  className?: string;
  testId?: string;
}

/** A labelled native <select>. For an "All" choice add an option with value ''. */
export function Select<T extends string = string>({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
  disabled,
  name,
  id,
  className,
  testId,
}: SelectProps<T>) {
  const generatedId = useId();
  const selectId = id ?? generatedId;

  return (
    <div className={cx(styles.field, className)}>
      <label htmlFor={selectId} className={cx(styles.label, hideLabel && 'sr-only')}>
        {label}
      </label>
      <select
        id={selectId}
        name={name}
        className={cx(styles.control, styles.select)}
        value={value}
        disabled={disabled}
        // The value always comes from `options`, so it is one of T.
        onChange={(event) => onChange(event.target.value as T)}
        data-testid={testId}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value} disabled={option.disabled}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}
