import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from '../../components/ui';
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

/** A required password input with a show/hide button inside the field. */
export function PasswordField({ id, label, value, onChange, autoComplete, error, hint, testId, toggleTestId }: PasswordFieldProps) {
  const { t } = useTranslation();
  const [visible, setVisible] = useState(false);
  const toggleLabel = visible ? t('auth:password.hide') : t('auth:password.show');

  return (
    <TextField
      id={id}
      type={visible ? 'text' : 'password'}
      label={label}
      value={value}
      onChange={onChange}
      error={error}
      hint={hint}
      required
      autoComplete={autoComplete}
      autoCapitalize="none"
      spellCheck={false}
      testId={testId}
      trailing={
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
      }
    />
  );
}
