package com.financetracker.ai.gmail;
import com.financetracker.ai.test.support.PostgreSQLTestSupport;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.config.DocumentPasswordCryptoService;
import com.financetracker.ai.domain.entity.EmailAttachment;
import com.financetracker.ai.domain.entity.EmailMessage;
import com.financetracker.ai.domain.entity.MailboxConnection;
import com.financetracker.ai.ingestion.EmailAlertAndBillParser;
import com.financetracker.ai.ingestion.email.FinancialEmailIntelligenceEngine;
import com.financetracker.ai.repository.jpa.EmailAttachmentRepository;
import com.financetracker.ai.repository.jpa.EmailMessageRepository;
import com.financetracker.ai.repository.jpa.FinancialSourceDocumentRepository;
import com.financetracker.ai.repository.jpa.GmailSyncJobRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import com.financetracker.ai.repository.jpa.MailboxConnectionRepository;
import com.financetracker.ai.repository.jpa.SourceTransactionEvidenceRepository;
import com.financetracker.ai.service.BankPdfPasswordDtos.SavePasswordRequest;
import com.financetracker.ai.service.BankPdfPasswordService;
import com.financetracker.ai.service.BillService;
import com.financetracker.ai.service.GmailApiTransport;
import com.financetracker.ai.service.GmailAttachmentIngestionService;
import com.financetracker.ai.service.GmailMessageProcessor;
import com.financetracker.ai.service.GmailSyncCoordinator;
import com.financetracker.ai.service.GmailSyncService;
import com.financetracker.ai.service.SecurityAuditService;
import com.financetracker.ai.service.TransactionIngestionWriter;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.encryption.AccessPermission;
import org.apache.pdfbox.pdmodel.encryption.StandardProtectionPolicy;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(properties = {
                "app.token-encryption.key=TestOAuthKey32BytesMaterialABCDEF12=",
        "app.document-password.key=TestDocVaultKey32BytesMaterial98765=",
        "app.ai.provider=none"
})
@ActiveProfiles("test")
class GmailCoordinatorAndAttachmentIntegrationTest extends PostgreSQLTestSupport {

    @Autowired private MailboxConnectionRepository connRepo;
    @Autowired private GmailSyncJobRepository jobRepo;
    @Autowired private EmailMessageRepository emailRepo;
    @Autowired private EmailAttachmentRepository attRepo;
    @Autowired private FinancialSourceDocumentRepository docRepo;
    @Autowired private JpaTransactionRepository txRepo;
    @Autowired private SourceTransactionEvidenceRepository evidenceRepo;
    @Autowired private FinancialEmailIntelligenceEngine emailEngine;
    @Autowired private TransactionIngestionWriter txWriter;
    @Autowired private GmailAttachmentIngestionService attService;
    @Autowired private EmailAlertAndBillParser billParser;
    @Autowired private BillService billService;
    @Autowired private com.financetracker.ai.ai.rag.DocumentIndexingService indexingService;
    @Autowired private DocumentPasswordCryptoService docCrypto;
    @Autowired private SecurityAuditService auditService;
    @Autowired private BankPdfPasswordService bankPwdService;
    @Autowired private ObjectMapper mapper;

    @Test
    void runsFullAndStaleRecoverySyncUnlocksEncryptedPdfAndDeduplicatesCrossSource() throws Exception {
        bankPwdService.create(new SavePasswordRequest(
                null, "HDFC", "HDFC Bank", "BANK", "4123",
                "MANUAL", "HDFC_CUST_ID", "CUST1234", 5));

        byte[] lockedPdf = createEncryptedStatementPdf("CUST1234");
        var transport = new StubGmailTransport(mapper, lockedPdf);
        var syncSvc = new GmailSyncService(docRepo, null, mapper, transport);
        var msgProc = new GmailMessageProcessor(
                emailRepo, docRepo, emailEngine, txWriter, attService,
                billParser, billService, indexingService, syncSvc, mapper);
        var coordinator = new GmailSyncCoordinator(
                connRepo, jobRepo, emailRepo, attRepo, syncSvc, msgProc, auditService);

        MailboxConnection conn = new MailboxConnection(
                UUID.randomUUID().toString(), "GMAIL", "test@gmail.com",
                "fake-access-token", "fake-refresh-token", "gmail.readonly", "CONNECTED");
        conn = connRepo.save(conn);

        // 1. Full Sync: processes email alert (INR 5000, ignores Avl Bal 45000) + locked PDF attachment
        var summary = coordinator.runSync(conn, null, "cid", "csec", true);
        assertEquals("FULL", summary.get("syncType"));
        assertEquals("7777", summary.get("historyId"));

        List<EmailAttachment> atts = attRepo.findByConnectionIdOrderByCreatedAtDesc(conn.getId());
        assertEquals(1, atts.size());
        assertEquals("IMPORTED", atts.get(0).getStatus());

        List<EmailMessage> emails = emailRepo.findTop50ByConnectionIdOrderByReceivedAtDesc(conn.getId());
        assertEquals(2, emails.size());

        long swiggyMatches = txRepo.findAll().stream()
                .filter(t -> "9988776655".equals(t.getReferenceId())
                        || (t.getAmount() != null && t.getAmount().compareTo(new java.math.BigDecimal("5000.00")) == 0))
                .count();
        assertEquals(1L, swiggyMatches, "Email alert + PDF statement with same UTR/tx must converge without duplicating");

        // 2. Stale historyId (404) automatically falls back to STALE_RECOVERY full sync cleanly
        MailboxConnection reloaded = connRepo.findById(conn.getId()).orElseThrow();
        transport.setFailHistoryWith404(true);
        var recovered = coordinator.runSync(reloaded, null, "cid", "csec", false);
        assertEquals("STALE_RECOVERY", recovered.get("syncType"));

        assertFalse(evidenceRepo.findByExternalRef("9988776655").isEmpty());
        assertTrue(docCrypto.isConfigured());
    }

    private static byte[] createEncryptedStatementPdf(String password) throws Exception {
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.beginText();
                cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 10);
                cs.newLineAtOffset(40, 720);
                cs.showText("HDFC Bank Statement Account XXXX4123");
                cs.endText();
                drawRow(cs, 695, "Date", "Narration", "Ref No", "Debit", "Credit", "Balance");
                drawRow(cs, 675, "10/12/2026", "UPI SWIGGY ORDER", "9988776655", "5,000.00", "", "45,000.00");
            }
            StandardProtectionPolicy pol = new StandardProtectionPolicy("OWNER", password, new AccessPermission());
            pol.setEncryptionKeyLength(128);
            doc.protect(pol);
            doc.save(out);
            return out.toByteArray();
        }
    }

    private static void drawRow(PDPageContentStream cs, float y, String c1, String c2, String c3,
                                String c4, String c5, String c6) throws Exception {
        String[] cols = {c1, c2, c3, c4, c5, c6};
        float[] xs = {40f, 115f, 250f, 355f, 425f, 495f};
        for (int i = 0; i < cols.length; i++) {
            cs.beginText();
            cs.setFont(new PDType1Font(Standard14Fonts.FontName.HELVETICA), 9);
            cs.newLineAtOffset(xs[i], y);
            cs.showText(cols[i]);
            cs.endText();
        }
    }

    private static final class StubGmailTransport implements GmailApiTransport {
        private final ObjectMapper mapper;
        private final byte[] pdfBytes;
        private boolean failHistoryWith404 = false;

        StubGmailTransport(ObjectMapper mapper, byte[] pdfBytes) {
            this.mapper = mapper;
            this.pdfBytes = pdfBytes;
        }

        void setFailHistoryWith404(boolean v) { this.failHistoryWith404 = v; }

        @Override
        public JsonNode getJsonWithRetry(String url, String accessToken) {
            try {
                if (url.endsWith("/profile")) {
                    return mapper.readTree("{\"historyId\":\"7777\"}");
                }
                if (url.contains("/messages?")) {
                    return mapper.readTree("{\"messages\":[{\"id\":\"gm-1\"},{\"id\":\"gm-2\"}]}");
                }
                if (url.contains("/messages/gm-1")) {
                    String html = Base64.getUrlEncoder().withoutPadding().encodeToString(
                            "<table><tr><td>Available Balance: Rs. 45,000.00</td><td>Transaction Amount: Rs. 5,000.00 debited from A/c XX4123 at Swiggy Ref 9988776655</td></tr></table>"
                                    .getBytes(StandardCharsets.UTF_8));
                    return mapper.readTree("""
                            {
                              "id":"gm-1","threadId":"th-1","historyId":"7777","internalDate":"1765353600000",
                              "payload":{
                                "mimeType":"text/html",
                                "headers":[{"name":"Subject","value":"HDFC Debit Alert"},{"name":"From","value":"alerts@hdfcbank.net"}],
                                "body":{"data":"%s"}
                              }
                            }""".formatted(html));
                }
                String txt = Base64.getUrlEncoder().withoutPadding().encodeToString(
                        "Attached HDFC monthly statement.".getBytes(StandardCharsets.UTF_8));
                return mapper.readTree("""
                        {
                          "id":"gm-2","threadId":"th-2","historyId":"7777","internalDate":"1765353600000",
                          "payload":{
                            "mimeType":"multipart/mixed",
                            "headers":[{"name":"Subject","value":"HDFC e-Statement"},{"name":"From","value":"alerts@hdfcbank.net"}],
                            "parts":[
                              {"mimeType":"text/plain","body":{"data":"%s"}},
                              {"filename":"HDFC_Dec2026.pdf","mimeType":"application/pdf","body":{"attachmentId":"att-1","size":%d}}
                            ]
                          }
                        }""".formatted(txt, pdfBytes.length));
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }

        @Override
        public JsonNode getJsonAllow404(String url, String accessToken) {
            if (failHistoryWith404) throw new StaleHistoryException("HTTP 404 stale");
            return getJsonWithRetry(url, accessToken);
        }

        @Override
        public byte[] getAttachmentBytes(String accessToken, String messageId, String attachmentId) {
            return pdfBytes;
        }
    }
}
