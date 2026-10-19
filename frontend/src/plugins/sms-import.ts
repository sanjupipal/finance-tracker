export interface ParseMessagesResult {
  count: number;
  messages: Array<{
    text: string;
    pattern: string;
    status: string;
  }>;
}

export interface ImportFileResult {
  fileName: string;
  content: string;
  contentType: string;
}

export interface SMSImportPlugin {
  presentDocumentPicker(): Promise<ImportFileResult>;
  parseMessages(options: { messages: string; format?: string }): Promise<ParseMessagesResult>;
}

// iOS SMS Import Plugin for Capacitor
// On non-iOS platforms, this provides a mock implementation
export const SMSImportPlugin: SMSImportPlugin = {
  presentDocumentPicker: async (): Promise<ImportFileResult> => {
    // Check if we're running on iOS with Capacitor
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - Capacitor is only available when building with Capacitor
    if (typeof Capacitor !== 'undefined' && 'Plugins' in Capacitor) {
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-ignore
      const { Plugins } = Capacitor as { Plugins: Record<string, { presentDocumentPicker?: () => Promise<ImportFileResult> }> };
      if (Plugins.SMSImportPlugin && typeof Plugins.SMSImportPlugin.presentDocumentPicker === 'function') {
        return Plugins.SMSImportPlugin.presentDocumentPicker();
      }
    }
    // Fallback for web/non-Capacitor: throw an informative error
    throw new Error('SMS Import is only available on iOS when built with Capacitor. Export messages from the Messages app (Share → Save to Files) and use the Upload option instead.');
  },

  parseMessages: async (options: { messages: string; format?: string }): Promise<ParseMessagesResult> => {
    const { messages, format } = options;
    const lines = messages.split('\n').filter((line) => line.trim());

    // Simple parsing - each non-empty line is treated as a message
    const parsedMessages = lines.map((text) => ({
      text,
      pattern: format && format !== 'auto' ? format : 'default',
      status: 'pending'
    }));

    return {
      count: parsedMessages.length,
      messages: parsedMessages
    };
  }
};
