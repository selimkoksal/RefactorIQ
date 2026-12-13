import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import fieldStyles from '../../components/ui/Field/Field.module.css';
import { cx } from '../../utils/cx';
import styles from './AuthForm.module.css';

interface PasswordFieldProps {
  /** Also the id of the <input>, so the page can move the focus to it. */
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** "current-password" on the sign-in form, "new-password" when choosing one. */
  autoComplete: 'current-password' | 'new-password';
  error?: string;
  hint?: string;
  testId: string;
  toggleTestId: string;
}

/**
 * A password input with a show/hide button. The shared TextField has no slot for a button inside
 * the control, so this composes the same field styles locally.
 */
export function PasswordField({ id, label, value, onChange, autoComplete, error, hint, testId, toggleTestId }: PasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = cx(hint && hintId, error && errorId) || undefined;
  const toggleLabel = visible ? t('auth:password.hide') : t('auth:password.show');

  return (
    <div className={fieldStyles.field}>
      <label htmlFor={id} className={fieldStyles.label}>
        {label}
        <span className={fieldStyles.required} aria-hidden="true">
          *
        </span>
      </label>
      <div className={styles.passwordControl}>
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className={cx(fieldStyles.control, styles.passwordInput)}
          value={value}
          required
          autoComplete={autoComplete}
          autoCapitalize="none"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          data-testid={testId}
        />
        <button
          type="button"
          className={styles.passwordToggle}
          aria-label={toggleLabel}
          aria-controls={id}
          title={toggleLabel}
          onClick={() => setVisible((current) => !current)}
          data-testid={toggleTestId}
        >
          {visible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
        </button>
      </div>
      {hint && (
        <p id={hintId} className={fieldStyles.hint}>
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className={fieldStyles.error} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
