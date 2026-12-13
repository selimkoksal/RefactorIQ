import { CircleAlert } from 'lucide-react';
import styles from './AuthForm.module.css';

interface FormAlertProps {
  /** Translated reason why the submit failed. */
  message: string;
  /** Extra backend messages that do not belong to a single field. */
  details?: readonly string[];
  testId: string;
}

/** Form-level failure message (wrong credentials, name already taken, server unreachable, ...). */
export function FormAlert({ message, details = [], testId }: FormAlertProps) {
  return (
    <div className={styles.alert} role="alert" data-testid={testId}>
      <CircleAlert className={styles.alertIcon} aria-hidden="true" />
      <div className={styles.alertBody}>
        <p>{message}</p>
        {details.length > 0 && (
          <ul className={styles.alertDetails}>
            {details.map((detail) => (
              <li key={detail}>{detail}</li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
