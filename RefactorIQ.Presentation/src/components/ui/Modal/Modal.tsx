import { X } from 'lucide-react';
import { useEffect, useId, useRef, type MouseEvent, type ReactNode, type SyntheticEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { cx } from '../../../utils/cx';
import styles from './Modal.module.css';

export interface ModalProps {
  open: boolean;
  title: string;
  /** Called for the close button, the Escape key and a click on the backdrop. */
  onClose: () => void;
  /** Buttons shown at the bottom right. */
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Set to false while an operation runs, so the dialog cannot be dismissed by accident. Default: true. */
  dismissible?: boolean;
  testId?: string;
  children: ReactNode;
}

/**
 * A modal dialog built on the native <dialog> element: the browser provides the focus trap,
 * the Escape key, the backdrop and returns focus to the opener when it closes.
 */
export function Modal({ open, title, onClose, footer, size = 'md', dismissible = true, testId = testIds.ui.modal, children }: ModalProps) {
  const { t } = useTranslation();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const requestClose = () => {
    if (dismissible) {
      onClose();
    }
  };

  // Escape: keep React in charge of the open state instead of letting the browser close the dialog.
  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    requestClose();
  };

  // The dialog element itself is only hit when the click lands on the backdrop.
  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) {
      requestClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className={cx(styles.dialog, size !== 'md' && styles[size])}
      aria-labelledby={titleId}
      onCancel={handleCancel}
      onClick={handleClick}
      data-testid={testId}
    >
      {open && (
        <div className={styles.panel}>
          <header className={styles.header}>
            <h2 id={titleId} className={styles.title}>
              {title}
            </h2>
            <button
              type="button"
              className={styles.close}
              aria-label={t('actions.close')}
              onClick={requestClose}
              disabled={!dismissible}
              data-testid={testIds.ui.modalClose}
            >
              <X aria-hidden="true" />
            </button>
          </header>
          <div className={styles.body}>{children}</div>
          {footer && <footer className={styles.footer}>{footer}</footer>}
        </div>
      )}
    </dialog>
  );
}
