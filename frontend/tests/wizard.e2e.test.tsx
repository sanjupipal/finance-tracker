// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AssistantProvider } from '../src/context/AssistantContext';
import { StatementWizard } from '../src/features/transactions/StatementWizard';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function jsonResp(data: unknown, status = 200) {
  const body = { success: status >= 200 && status < 300, data, message: status >= 400 ? String(data) : 'OK' };
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
    json: async () => body,
  };
}

async function flushUi(ms = 25) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe('StatementWizard end-to-end UI flow', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('walks Upload -> Password Modal -> Detection -> Filter/Edit -> Failed Recon Gate -> Confirm -> Completion', async () => {
    const baseDetail = (status: string, bank = 'HDFC Bank', ackVal = status) => ({
      statement: {
        id: 'st-e2e',
        fileName: 'locked.pdf',
        fileSize: 2048,
        detectedFormat: 'PDF_DIGITAL',
        statementCategory: 'BANK',
        detectedBank: bank,
        accountHint: '4092',
        currency: 'INR',
        periodStart: '2026-08-01',
        periodEnd: '2026-08-31',
        pageCount: 2,
        status: 'PREVIEW_READY',
        validationStatus: ackVal,
        parserVersion: 'pdf-coord-2.0.0',
        targetAccountId: 'A01',
        targetPersonId: 'P01',
        importBatchId: null,
        createdAt: '2026-08-31T12:00:00',
        validation: {
          status: ackVal,
          totalRows: 2,
          validRows: 1,
          needsReviewRows: 1,
          invalidRows: 0,
          excludedRows: 0,
          duplicateRows: 0,
          sortOrder: 'ASC',
          computedDebits: 500,
          computedCredits: 1000,
          openingBalance: 5000,
          closingBalance: 5500,
          expectedClosingBalance: 5500,
          balanceDelta: 0,
          balanceCheckApplicable: true,
          balanceMatched: ackVal !== 'FAILED',
          runningBalanceBreaks: 0,
          previousCardBalance: null,
          totalAmountDue: null,
          expectedCardDue: null,
          checks: ['Closing balance checked'],
          warnings: [],
        },
      },
      rows: [
        {
          id: 'row-1',
          rowIndex: 0,
          sourcePage: 1,
          sourceRow: 1,
          extractionMethod: 'PDF_COORDINATE',
          rawLine: '05/08/2026 SWIGGY 500.00',
          txDate: '2026-08-05 12:00:00',
          valueDate: null,
          postingDate: null,
          description: 'UPI/SWIGGY ORDER',
          merchant: 'SWIGGY',
          referenceId: 'UTR1',
          utrNumber: 'UTR1',
          upiTxId: null,
          chequeNumber: null,
          debitAmount: 500,
          creditAmount: null,
          amount: 500,
          currency: 'INR',
          direction: 'DEBIT',
          runningBalance: 4500,
          txType: 'EXPENSE',
          subtype: 'PURCHASE',
          paymentMethod: 'UPI',
          categoryId: 'W01',
          cardLast4: null,
          confidence: 0.92,
          duplicateClass: 'NEW',
          duplicateMatchTxId: null,
          rowStatus: 'READY',
          validationNotes: null,
          included: true,
          persistedTxId: null,
        },
        {
          id: 'row-2',
          rowIndex: 1,
          sourcePage: 2,
          sourceRow: 2,
          extractionMethod: 'PDF_OCR',
          rawLine: '10/08/2026 REFUND 1000.00 CR',
          txDate: '2026-08-10 12:00:00',
          valueDate: null,
          postingDate: null,
          description: 'AMAZON REFUND',
          merchant: 'AMAZON',
          referenceId: 'UTR2',
          utrNumber: 'UTR2',
          upiTxId: null,
          chequeNumber: null,
          debitAmount: null,
          creditAmount: 1000,
          amount: 1000,
          currency: 'INR',
          direction: 'CREDIT',
          runningBalance: 5500,
          txType: 'REFUND',
          subtype: 'REFUND',
          paymentMethod: 'BANK_TRANSFER',
          categoryId: null,
          cardLast4: null,
          confidence: 0.72,
          duplicateClass: 'NEW',
          duplicateMatchTxId: null,
          rowStatus: 'NEEDS_REVIEW',
          validationNotes: 'OCR review',
          included: true,
          persistedTxId: null,
        },
      ],
    });

    let uploadAttempt = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/settings/accounts')) return jsonResp([{ id: 'A01', name: 'HDFC Savings', institution: 'HDFC Bank', accountType: 'BANK' }]);
      if (url.endsWith('/settings/categories')) return jsonResp([{ id: 'W01', name: 'Dining', groupType: 'WANTS' }]);
      if (url.endsWith('/settings/persons')) return jsonResp([{ id: 'P01', name: 'Household' }]);
      if (url.endsWith('/statements/upload')) {
        uploadAttempt++;
        if (uploadAttempt === 1) {
          return {
            ok: false,
            status: 422,
            text: async () => JSON.stringify({ errorCode: 'PDF_PASSWORD_REQUIRED', error: 'PDF_PASSWORD_REQUIRED' }),
            json: async () => ({ errorCode: 'PDF_PASSWORD_REQUIRED' }),
          };
        }
        return jsonResp(baseDetail('FAILED'), 201);
      }
      if (url.endsWith('/statements/st-e2e') && init?.method === 'PATCH') {
        return jsonResp(baseDetail('PASSED', 'ICICI Bank', 'PASSED'));
      }
      if (url.includes('/rows/row-1') && init?.method === 'PATCH') {
        return jsonResp(baseDetail('PASSED', 'ICICI Bank', 'PASSED'));
      }
      if (url.endsWith('/confirm')) {
        return jsonResp({
          statementId: 'st-e2e',
          batchId: 'b-1',
          accountId: 'A01',
          totalRows: 2,
          importedConfirmed: 1,
          importedReview: 1,
          skippedDuplicates: 0,
          skippedExcluded: 0,
          failedRows: 0,
          validationStatus: 'PASSED',
        });
      }
      return jsonResp({});
    });
    vi.stubGlobal('fetch', fetchMock);

    const onImported = vi.fn(async () => {});
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    await act(async () => {
      root.render(
        <MemoryRouter>
          <QueryClientProvider client={qc}>
            <AssistantProvider>
              <StatementWizard onImported={onImported} />
            </AssistantProvider>
          </QueryClientProvider>
        </MemoryRouter>,
      );
    });
    await flushUi();

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const pdfFile = new File(['%PDF-1.7'], 'locked.pdf', { type: 'application/pdf' });
    Object.defineProperty(fileInput, 'files', { value: [pdfFile], configurable: true });
    await act(async () => {
      fileInput.dispatchEvent(new Event('change', { bubbles: true }));
    });

    const parseBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Parse & Preview'))!;
    await act(async () => {
      parseBtn.click();
    });
    await flushUi();

    // Password modal should open for 422 PDF_PASSWORD_REQUIRED
    const dialog = container.querySelector('[role="dialog"]');
    expect(dialog?.textContent).toContain('Unlock Encrypted PDF Statement');

    const pwInput = container.querySelector('input[aria-label="PDF statement password"]') as HTMLInputElement;
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(pwInput, 'secret');
      pwInput.dispatchEvent(new Event('input', { bubbles: true }));
      pwInput.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const unlockBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Unlock & Preview'))!;
    await act(async () => {
      unlockBtn.click();
    });
    await flushUi();

    // Failed validationStatus must disable Confirm button until mismatch checkbox or fix clears FAILED
    expect(container.textContent).toContain('Validation Status: Failed');
    let confirmBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Confirm & Import')) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    // Override bank -> backend returns PASSED -> Confirm enables & succeeds
    const bankSelect = container.querySelector('select[aria-label="Override Bank"]') as HTMLSelectElement;
    await act(async () => {
      bankSelect.value = 'ICICI Bank';
      bankSelect.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await flushUi();

    // Filter pill check: Credits filter hides Debit row
    const creditsBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.startsWith('Credits ('))!;
    await act(async () => {
      creditsBtn.click();
    });
    expect(container.querySelectorAll('tbody tr').length).toBe(1);

    confirmBtn = Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.includes('Confirm & Import')) as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(false);
    await act(async () => {
      confirmBtn.click();
    });
    await flushUi();

    expect(onImported).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain('Statement Successfully Integrated');
    expect(container.textContent).toContain('Ask AI About This Statement');
  });
});
