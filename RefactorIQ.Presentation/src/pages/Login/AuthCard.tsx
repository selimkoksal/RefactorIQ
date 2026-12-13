import type { ReactNode } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import styles from './AuthForm.module.css';

interface AuthCardProps {
  /** Translated page title (rendered as the <h1>). */
  title: string;
  description: string;
  /** The line under the form that links to the other auth page. */
  footer: ReactNode;
  testId: string;
  children: ReactNode;
}

/** The centred card shared by the sign-in and registration pages (AuthLayout provides brand and tagline). */
export function AuthCard({ title, description, footer, testId, children }: AuthCardProps) {
  return (
    <section className={styles.card} data-testid={testId}>
      <PageHeader title={title} description={description} />
      {children}
      <p className={styles.footer}>{footer}</p>
    </section>
  );
}
