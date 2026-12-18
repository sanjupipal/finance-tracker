import { useId, useRef, type ReactNode, type RefObject } from 'react';
import { useModalFocus } from '../../hooks/useModalFocus';
import { Button, type ButtonVariant } from './Button';

export interface OverlayProps {
  /** Pass `false` to keep the element mounted in the tree without showing it. */
  open?: boolean;
  title: string;
  onClose: () => void;
  initialFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
}

function Layer({
  title,
  onClose,
  initialFocus,
  children,
  backdrop,
  panel,
  titleClass,
  closeButton,
}: OverlayProps & { backdrop: string; panel: string; titleClass?: string; closeButton: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  useModalFocus(ref, { initialFocus, onEscape: onClose });
  const heading = (
    <h2 id={titleId} className={titleClass}>
      {title}
    </h2>
  );
  return (
    <div className={backdrop} role="presentation" onMouseDown={onClose}>
      <div
        ref={ref}
        className={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        {closeButton ? (
          <div className="flex-between">
            {heading}
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          </div>
        ) : (
          heading
        )}
        {children}
      </div>
    </div>
  );
}

/** Centred dialog. */
export function Dialog({ open = true, ...props }: OverlayProps) {
  return open ? <Layer {...props} backdrop="modal-backdrop" panel="modal stack-md" closeButton /> : null;
}

/** Right-hand panel from 768 px, full-height sheet below. */
export function Drawer({ open = true, ...props }: OverlayProps) {
  return open ? (
    <Layer {...props} backdrop="drawer-backdrop" panel="drawer-panel" titleClass="drawer-title" closeButton />
  ) : null;
}

/** Bottom sheet. */
export function Sheet({ open = true, ...props }: OverlayProps) {
  return open ? (
    <Layer {...props} backdrop="sheet-backdrop" panel="sheet-panel" titleClass="drawer-title" closeButton />
  ) : null;
}

export interface ConfirmDialogProps {
  /** Names the object, e.g. "Delete Sample Cafe, − ₹1,850?" */
  title: string;
  /** States the effect of confirming. */
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** `danger` for delete only. */
  variant?: Extract<ButtonVariant, 'primary' | 'danger'>;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  pending = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // Cancel is first in the panel, so it receives focus: the safe choice.
  useModalFocus(ref, { onEscape: onCancel });
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onCancel}>
      <div
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        tabIndex={-1}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        <div className="modal-actions">
          <Button variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={variant} loading={pending} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
