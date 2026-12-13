import { ChevronDown, LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { testIds } from '../../app/testIds';
import { useAuth } from '../../auth/AuthContext';
import { useLabels } from '../../i18n/useLabels';
import { Badge } from '../ui/Badge/Badge';
import styles from './UserMenu.module.css';

/** Shows who is signed in and offers "Sign out". Closes on Escape and on a click outside. */
export function UserMenu() {
  const { t } = useTranslation();
  const { enumLabel } = useLabels();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) {
      return;
    }
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', closeOnOutsidePress);
    return () => document.removeEventListener('pointerdown', closeOnOutsidePress);
  }, [open]);

  if (user === null) {
    return null;
  }

  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape' && open) {
      setOpen(false);
      triggerRef.current?.focus();
    }
  };

  return (
    <div className={styles.root} ref={rootRef} onKeyDown={closeOnEscape}>
      <button
        ref={triggerRef}
        type="button"
        className={styles.trigger}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${t('userMenu.label')}: ${user.userName}`}
        onClick={() => setOpen((current) => !current)}
        data-testid={testIds.userMenu.button}
      >
        <UserRound aria-hidden="true" />
        <span className={styles.name}>{user.userName}</span>
        <ChevronDown aria-hidden="true" />
      </button>
      {open && (
        <div id={menuId} className={styles.menu} data-testid={testIds.userMenu.menu}>
          <div className={styles.identity}>
            <span className={styles.caption}>{t('userMenu.signedInAs')}</span>
            <span className={styles.identityName} data-testid={testIds.userMenu.userName}>
              {user.userName}
            </span>
            <span className={styles.email} data-testid={testIds.userMenu.email}>
              {user.email}
            </span>
            <span className={styles.role}>
              <Badge tone={user.role === 'Admin' ? 'accent' : 'neutral'} testId={testIds.userMenu.role}>
                {enumLabel('role', user.role)}
              </Badge>
            </span>
          </div>
          <button type="button" className={styles.item} onClick={logout} data-testid={testIds.userMenu.logout}>
            <LogOut aria-hidden="true" />
            {t('actions.signOut')}
          </button>
        </div>
      )}
    </div>
  );
}
