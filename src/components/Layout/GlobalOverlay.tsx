// Global overlay host — renders the toast and the confirm modal above all routes.

import { useState } from 'react';
import { useNetra } from '../../context/NetraContext';
import { TerminalActivityDock } from '../UI/TerminalActivityDock';
import { waitForNextPaint } from '../../utils/waitForNextPaint';

export default function GlobalOverlay() {
  const {
    toast,
    confirmModal,
    setConfirmModal,
  } = useNetra();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const closeModal = () => {
    if (!isSubmitting) setConfirmModal(null);
  };

  const confirmModalAction = async () => {
    if (!confirmModal || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await waitForNextPaint();
      await confirmModal.onConfirm();
      setConfirmModal(null);
    } catch {
      // The action owns the error message. Keep the dialog available for retry.
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      {confirmModal && (
        <div
          className="mini-popup-backdrop"
          role="presentation"
          onClick={closeModal}
        >
          <div
            className={`mini-popup ${confirmModal.isDanger === false ? 'is-info' : 'is-danger'}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-confirm-title"
            onClick={e => e.stopPropagation()}
          >
            <div className="mini-popup-accent" aria-hidden="true" />

            <div className="mini-popup-body">
              <div id="global-confirm-title" className="mini-popup-title">
                {confirmModal.title}
              </div>
              <div className="mini-popup-description">
                {confirmModal.desc}
              </div>
              <div className="mini-popup-actions">
                <button
                  onClick={closeModal}
                  disabled={isSubmitting}
                  className="mini-popup-button is-secondary"
                >
                  {confirmModal.cancelText || 'Cancel'}
                </button>
                <button
                  onClick={confirmModalAction}
                  disabled={isSubmitting}
                  data-activity-label={confirmModal.loadingText || 'Processing'}
                  className="mini-popup-button is-primary"
                >
                  {isSubmitting ? (confirmModal.loadingText || 'Processing…') : (confirmModal.confirmText || 'Confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {isSubmitting ? (
        <TerminalActivityDock
          loading
          message={confirmModal?.loadingText || 'Processing'}
        />
      ) : toast ? (
        <TerminalActivityDock message={toast.msg} tone={toast.type} />
      ) : null}
    </>
  );
}
