'use client';

export { AkilioWidget } from './AkilioWidget';
export { InlineDecisionCard } from './components/InlineDecisionCard';
export { SectionPrompt } from './components/SectionPrompt';
export { TextSelectionPrompt } from './components/TextSelectionPrompt';
export { AkilioClient } from './lib/client';
export type * from './types';

export { resolveLanguagePack } from './locales';

export {
  NativeProtocolError,
  subscribeNativeConversation,
} from './lib/native-handover';
export type {
  NativeConnectionStatus,
  NativeConversationMessage,
  NativeHandoverState,
  NativeHistoryPage,
  NativeSubscription,
  NativeSubscriptionOptions,
} from './lib/native-handover';
