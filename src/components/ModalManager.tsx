import React, { useCallback, useEffect } from 'react';
import { useModal } from '../context/ModalContext';
import { useSettings } from '../context/SettingsContext';
import { useTierLimits } from '../context/TierLimitsContext';
import CreateFolderModal from '~components/modals/CreateFolderModal';
import ColorPickerModal from '~components/modals/ColorPickerModal';
import DeleteFolderModal from '~components/modals/DeleteFolderModal';
import AddChatModal from '~components/modals/AddChatModal';
import RenameFolderModal from '~components/modals/RenameFolderModal';
import AddSubfolderModal from '~components/modals/AddSubfolderModal';
import RenameChatModal from '~components/modals/RenameChatModal';
import DeleteChatModal from '~components/modals/DeleteChatModal';
import MoveChatModal from '~components/modals/MoveChatModal';
import AddToFolderModal from '~components/modals/AddToFolderModal';

import PaywallModal from '~components/modals/PaywallModal';
import { OPEN_FUNNEL_EVENT } from '~lib/funnel';
import FunnelModal from '~components/modals/FunnelModal';
import PromptModal from '~components/modals/PromptModal';
import { WHATS_NEW_VERSION } from '~lib/featureFlags';

interface ModalManagerProps {
  enablePaywallListener?: boolean;
}

const ModalManager: React.FC<ModalManagerProps> = ({ enablePaywallListener = false }) => {
  const { type, isOpen, data, onClose, onOpen } = useModal();
  const { updateSettings } = useSettings();
  const { showPaywall } = useTierLimits();

  // Esc or a click outside. Closing the first-run dialog keeps the defaults;
  // without saving that, it would come back on every page load.
  const dismiss = useCallback(() => {
    if (type === 'funnel' && (data?.step === 'intro' || data?.step === 'whatsNew')) void updateSettings({ hasSeenOnboarding: true, whatsNewSeen: WHATS_NEW_VERSION });
    onClose();
  }, [type, data, updateSettings, onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismiss();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, dismiss]);

  useEffect(() => {
    if (!enablePaywallListener) return;

    const handleAddToFolder = (event: CustomEvent) => {
      const { chatId, chatTitle, chatUrl } = event.detail || {}
      if (!chatId) return
      onOpen("addToFolder", { chatId, chatTitle, chatUrl })
    }

    globalThis.addEventListener(
      "gemfolders-add-to-folder",
      handleAddToFolder as EventListener
    )

    return () => {
      globalThis.removeEventListener(
        "gemfolders-add-to-folder",
        handleAddToFolder as EventListener
      )
    }
  }, [onOpen, enablePaywallListener])

  useEffect(() => {
    if (!enablePaywallListener) return;

    const handleOpenPaywall = (event: CustomEvent) => {
      const { reason } = event.detail || {};
      showPaywall(reason);
    };

    const handleOpenFunnel = (event: CustomEvent) => {
      onOpen('funnel', event.detail);
    };

    globalThis.addEventListener('gemfolders-open-paywall-modal', handleOpenPaywall as EventListener);
    globalThis.addEventListener(OPEN_FUNNEL_EVENT, handleOpenFunnel as EventListener);

    return () => {
      globalThis.removeEventListener('gemfolders-open-paywall-modal', handleOpenPaywall as EventListener);
      globalThis.removeEventListener(OPEN_FUNNEL_EVENT, handleOpenFunnel as EventListener);
    };
  }, [onOpen, showPaywall, enablePaywallListener]);

  if (!isOpen || !type) return null;

  const isTopPositioned = type === 'deleteFolder' || type === 'renameFolderModal' || type === 'renameChatModal' || type === 'deleteChatModal';
  const isTransparentOverlay = type === 'createFolder' || type === 'addSubfolder' || type === 'prompt';

  const handleOverlayClick = (e: React.MouseEvent) => {
    if (type === 'addSubfolder') {
      e.stopPropagation();
      return;
    }
    dismiss();
  };

  return (
    <div
      data-modal-overlay="true"
      className={`organizer-fixed organizer-inset-0 organizer-overflow-x-hidden
        ${type === 'paywall' || type === 'funnel' ? 'organizer-bg-black/50 organizer-backdrop-blur-sm' : 'organizer-bg-transparent'}
        ${isTransparentOverlay ? '' : 'organizer-flex organizer-justify-center'}
        ${isTopPositioned ? 'organizer-items-start organizer-pt-[20vh]' : ''}
        ${!isTopPositioned && !isTransparentOverlay ? 'organizer-items-center' : ''}
      `}
      style={{ zIndex: 2147483600 }}
      onClick={handleOverlayClick}
    >
      <div
        className={`organizer-pointer-events-auto organizer-max-w-full ${!isTransparentOverlay ? 'modal-animate-enter' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        {type === 'createFolder' && <CreateFolderModal />}
        {type === 'colorPicker' && <ColorPickerModal />}
        {type === 'deleteFolder' && <DeleteFolderModal />}
        {type === 'addChat' && <AddChatModal />}
        {type === 'renameFolderModal' && <RenameFolderModal />}
        {type === 'addSubfolder' && <AddSubfolderModal />}
        {type === 'renameChatModal' && <RenameChatModal />}
        {type === 'deleteChatModal' && <DeleteChatModal />}
        {type === 'moveChatModal' && <MoveChatModal />}
        {type === 'addToFolder' && <AddToFolderModal />}
        {type === 'paywall' && <PaywallModal />}
        {type === 'funnel' && <FunnelModal />}
        {type === 'prompt' && <PromptModal />}
      </div>
    </div>
  );
};

export default ModalManager;
