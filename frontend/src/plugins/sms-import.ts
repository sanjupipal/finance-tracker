export interface ImportFileResult {
  fileName: string;
  content: string;
  contentType: string;
}

interface CapacitorBridge {
  Capacitor?: {
    Plugins?: {
      SMSImportPlugin?: {
        presentDocumentPicker?: () => Promise<ImportFileResult>;
      };
    };
  };
}

export const SMSImportPlugin = {
  presentDocumentPicker: async (): Promise<ImportFileResult> => {
    const bridge = (globalThis as unknown as CapacitorBridge).Capacitor;
    const picker = bridge?.Plugins?.SMSImportPlugin?.presentDocumentPicker;
    if (typeof picker === 'function') {
      return picker();
    }
    throw new Error(
      'SMS Import is only available on iOS native runtime. Export messages from Messages and use Upload instead.',
    );
  },
};
