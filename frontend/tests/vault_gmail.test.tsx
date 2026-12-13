// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { BankPasswordsCard } from '../src/features/settings/BankPasswordsCard';
import { GmailTelemetryCard } from '../src/features/transactions/GmailTelemetryCard';

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../src/services/api/bankPasswords', () => ({
  getVaultStatus: vi.fn().mockResolvedValue({ configured: true, activeKeyVersion: 1, totalRules: 1, lockedRules: 0 }),
  listBankPasswords: vi.fn().mockResolvedValue([
    {
      id: 'rule-1',
      bankKey: 'HDFC',
      bankDisplayName: 'HDFC Credit Card',
      statementKind: 'CREDIT_CARD',
      accountLast4: '4123',
      passwordMode: 'DOCUMENTED_TEMPLATE',
      templateCode: 'NAME4_UPPER_CARD4',
      maskedHint: '•••• (8 chars)',
      keyVersion: 1,
      enabled: true,
      failedAttempts: 0,
      maxAttempts: 5,
      locked: false,
      lastStatus: 'UNLOCK_SUCCEEDED',
    },
  ]),
  listBankPasswordTemplates: vi.fn().mockResolvedValue([
    {
      bankKey: 'HDFC',
      bankDisplayName: 'HDFC Credit Card',
      statementKind: 'CREDIT_CARD',
      templateCode: 'NAME4_UPPER_CARD4',
      patternLabel: 'First 4 letters of Name + Last 4 digits',
      exampleFormat: 'RAHU1234',
      confidence: 'HIGH',
    },
  ]),
  createBankPassword: vi.fn(),
  updateBankPassword: vi.fn(),
  deleteBankPassword: vi.fn(),
  rotateVaultKeys: vi.fn(),
}));

async function flushUi(ms = 35) {
  await act(async () => {
    await new Promise((r) => setTimeout(r, ms));
  });
}

describe('BankPasswordsCard & GmailTelemetryCard', () => {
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
    vi.clearAllMocks();
  });

  it('renders encrypted bank password vault without exposing plaintext passwords', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
      root.render(
        <QueryClientProvider client={qc}>
          <MemoryRouter>
            <BankPasswordsCard persons={[]} onNotify={vi.fn()} />
          </MemoryRouter>
        </QueryClientProvider>,
      );
    });
    await flushUi();

    expect(container.textContent).toContain('Connected Banks · Statement Passwords');
    expect(container.textContent).toContain('•••• (8 chars)');
    expect(container.textContent).not.toContain('RAHU4123');
  });

  it('shows Gmail sync jobs and password-required remediation link', async () => {
    await act(async () => {
      root.render(
        <MemoryRouter>
          <GmailTelemetryCard
            jobs={[
              {
                id: 'j1',
                syncType: 'INCREMENTAL',
                status: 'COMPLETED',
                startedAt: '2026-12-13T10:00:00',
                pagesFetched: 1,
                messagesDiscovered: 12,
                messagesProcessed: 12,
                financialEmailsDetected: 4,
                attachmentsDetected: 1,
                attachmentsImported: 0,
                transactionsCreated: 3,
                skippedCount: 8,
                duplicateCount: 1,
                failedCount: 0,
              },
            ]}
            attachments={[
              {
                id: 'a1',
                fileName: 'HDFC_Stmt.pdf',
                detectedFormat: 'PDF_DIGITAL',
                detectedBank: 'HDFC',
                statementKind: 'CREDIT_CARD',
                status: 'PASSWORD_REQUIRED',
                failedAttempts: 0,
                errorMessage: 'Configure password in Settings',
                createdAt: '2026-12-13T10:00:00',
              },
            ]}
            emails={[
              {
                id: 'e1',
                gmailMessageId: 'gm-1',
                subject: 'HDFC Bank Alert',
                senderDomain: 'hdfcbank.net',
                notificationType: 'DEBIT_ALERT',
                flowDirection: 'OUTFLOW',
                economicClass: 'EXPENSE',
                confidenceTier: 'HIGH',
                processingStatus: 'PROCESSED',
                extractedAmount: 5000,
              },
            ]}
          />
        </MemoryRouter>,
      );
    });

    expect(container.textContent).toContain('Configure 1 PDF Password');
    expect(container.textContent).toContain('INCREMENTAL');
  });
});
