import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../../app/testIds';
import { Button } from '../Button/Button';
import { Modal } from './Modal';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  /** What will happen, in one or two sentences. */
  message: ReactNode;
  /** Label of the confirming button — name the action ("Delete analysis"), not "OK". */
  confirmLabel: string;
  /** Default: "Cancel". */
  cancelLabel?: string;
  /** `danger` for destructive actions. Default: primary. */
  tone?: 'primary' | 'danger';
  /** True while the confirmed operation runs: shows a spinner and blocks closing. */
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  testId?: string;
}

/** Asks the user to confirm an action before it runs. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = 'primary',
  busy = false,
  onConfirm,
  onCancel,
  testId = testIds.ui.confirmDialog,
}: ConfirmDialogProps) {
  const { t } = useTranslation();

  return (
    <Modal
      open={open}
      title={title}
      onClose={onCancel}
      size="sm"
      dismissible={!busy}
      testId={testId}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy} testId={testIds.ui.confirmCancel}>
            {cancelLabel ?? t('actions.cancel')}
          </Button>
          <Button variant={tone} onClick={onConfirm} loading={busy} testId={testIds.ui.confirmAccept}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message}
    </Modal>
  );
}
