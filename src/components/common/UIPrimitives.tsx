import React from 'react';
import { X } from 'lucide-react';
import { FamSyncLogoIcon } from './FamSyncLogo';

/**
 * Opal / Apple-inspired surface hierarchy & radius scale:
 * - Small controls / pills: rounded-full or rounded-lg (8px)
 * - Buttons & inputs: rounded-xl (12px)
 * - Cards / panels: rounded-2xl (16px)
 * - Modals / dialogs: rounded-[22px]
 */

export const Panel: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <div
    className={`bg-surface border border-line rounded-2xl shadow-[0_1px_2px_rgba(41,39,31,0.03),0_8px_24px_-16px_rgba(41,39,31,0.08)] ${className}`}
  >
    {children}
  </div>
);

export const Pill: React.FC<{
  children: React.ReactNode;
  tone?: 'neutral' | 'accent' | 'blue' | 'amber' | 'danger';
  className?: string;
}> = ({ children, tone = 'neutral', className = '' }) => {
  const styles = {
    neutral: 'bg-subtle text-muted border-line',
    accent: 'bg-accent-soft text-ink border-accent/25',
    blue: 'bg-blueaccent-soft text-blueaccent border-transparent',
    amber: 'bg-amberaccent-soft text-amberaccent border-amberaccent/20',
    danger: 'bg-danger-soft text-danger border-danger/20',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium border ${styles[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

export const AvatarDot: React.FC<{
  initials: string;
  color: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}> = ({ initials, color, size = 'sm' }) => {
  const sizes = {
    xs: 'w-5 h-5 text-[9px]',
    sm: 'w-7 h-7 text-[11px]',
    md: 'w-9 h-9 text-xs',
    lg: 'w-11 h-11 text-sm',
  };
  return (
    <span
      className={`${sizes[size]} rounded-full inline-flex items-center justify-center font-semibold text-white shrink-0 select-none ring-1 ring-black/5`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {initials}
    </span>
  );
};

export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}> = ({ open, onClose, title, subtitle, children, maxWidth = 'max-w-lg' }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[4px] animate-subtle"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} bg-surface border border-line rounded-[22px] shadow-[0_24px_60px_-16px_rgba(25,22,15,0.28)] overflow-hidden max-h-[90vh] flex flex-col`}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-line">
          <div>
            <h2 className="text-[15px] font-semibold text-ink tracking-tight">{title}</h2>
            {subtitle && <p className="text-xs text-muted mt-0.5 leading-relaxed">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-muted hover:text-ink hover:bg-hoverbg transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon?: React.ReactNode;
  showBee?: boolean;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}> = ({ icon, showBee = false, title, description, actionLabel, onAction }) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-6 rounded-2xl border border-dashed border-line bg-subtle/60">
    {showBee ? (
      <div className="mb-3">
        <FamSyncLogoIcon size={44} />
      </div>
    ) : (
      icon && (
        <div className="w-10 h-10 rounded-xl bg-surface border border-line text-muted flex items-center justify-center mb-3 shadow-xs">
          {icon}
        </div>
      )
    )}
    <h3 className="text-sm font-semibold text-ink">{title}</h3>
    <p className="text-xs text-muted mt-1 max-w-xs leading-relaxed">{description}</p>
    {actionLabel && onAction && (
      <button onClick={onAction} className={`${btnPrimary} mt-4`}>
        {actionLabel}
      </button>
    )}
  </div>
);

export const Label: React.FC<{ children: React.ReactNode; htmlFor?: string }> = ({
  children,
  htmlFor,
}) => (
  <label
    htmlFor={htmlFor}
    className="block text-[11px] font-medium uppercase tracking-[0.04em] text-muted mb-1.5"
  >
    {children}
  </label>
);

export const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl bg-bg border border-line text-[13px] text-ink placeholder:text-faint hover:border-accent/40 focus:border-accent focus:bg-surface focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_18%,transparent)] outline-none transition';

export const btnPrimary =
  'inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-accent text-accent-text border border-black/[0.06] shadow-[0_1px_2px_rgba(41,39,31,0.10)] text-[13px] font-medium hover:brightness-[0.96] active:scale-[0.985] transition disabled:opacity-45 disabled:cursor-not-allowed';

export const btnSecondary =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface border border-line text-ink shadow-[0_1px_2px_rgba(41,39,31,0.03)] text-[13px] font-medium hover:bg-hoverbg hover:border-accent/35 active:scale-[0.985] transition disabled:opacity-45 disabled:cursor-not-allowed';

export const btnDanger =
  'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-danger text-white border border-black/[0.06] shadow-[0_1px_2px_rgba(41,39,31,0.10)] text-[13px] font-medium hover:brightness-[0.96] active:scale-[0.985] transition disabled:opacity-45 disabled:cursor-not-allowed';

export const SectionTitle: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
    <div>
      <h1 className="text-[21px] font-semibold text-ink tracking-[-0.02em]">{title}</h1>
      {subtitle && <p className="text-[13px] text-muted mt-0.5">{subtitle}</p>}
    </div>
    {action}
  </div>
);
