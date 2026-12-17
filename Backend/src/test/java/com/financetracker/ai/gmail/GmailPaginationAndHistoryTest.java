package com.financetracker.ai.gmail;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ingestion.email.MimeEmailExtractor;
import com.financetracker.ai.service.GmailApiTransport;
import com.financetracker.ai.service.GmailSyncService;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Base64;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Test;

class GmailPaginationAndHistoryTest {

    private final ObjectMapper mapper = new ObjectMapper();

    @Test
    void paginatesUnboundedAcross5250MessagesWithoutTruncation() {
        var fake = new FakeTransport(5250, false);
        var svc = new GmailSyncService(null, null, mapper, fake);

        var res = svc.listAllMessages("tok", null);

        assertEquals(5250, res.messageIds().size());
        assertEquals(11, res.pagesFetched());
        assertEquals("99000", res.baselineHistoryId());
        assertEquals("msg-1", res.messageIds().get(0));
        assertEquals("msg-5250", res.messageIds().get(5249));
    }

    @Test
    void handles500And501BoundarySizesCleanly() {
        for (int n : List.of(1, 50, 100, 500, 501, 1000)) {
            var svc = new GmailSyncService(null, null, mapper, new FakeTransport(n, false));
            var res = svc.listAllMessages("tok", null);
            assertEquals(n, res.messageIds().size(), "Expected full retrieval for count=" + n);
        }
    }

    @Test
    void processesHistoryAddedDeletedAndStale404Fallback() {
        var healthy = new FakeTransport(5, false);
        var svc = new GmailSyncService(null, null, mapper, healthy);
        var hist = svc.listHistoryChanges("tok", "1000");

        assertTrue(hist.addedMessageIds().contains("m-new-2"));
        assertTrue(hist.deletedMessageIds().contains("m-new-1"));
        assertEquals(Set.of("m-label-1"), hist.labelChangedMessageIds());
        assertEquals("1055", hist.latestHistoryId());

        var staleSvc = new GmailSyncService(null, null, mapper, new FakeTransport(5, true));
        assertThrows(GmailApiTransport.StaleHistoryException.class,
                () -> staleSvc.listHistoryChanges("tok", "stale-1"));
    }

    @Test
    void extractsHtmlTableBodiesAlongsidePlainBoilerplateAndDecodesUnpaddedBase64Url() throws Exception {
        String plain = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("View statement details below.".getBytes(StandardCharsets.UTF_8));
        String html = Base64.getUrlEncoder().withoutPadding()
                .encodeToString("<table><tr><td>Transaction Amount</td><td>INR 4,250.00 debited at Swiggy</td></tr></table>"
                        .getBytes(StandardCharsets.UTF_8));

        String json = """
                {
                  "mimeType": "multipart/mixed",
                  "parts": [
                    {
                      "mimeType": "multipart/alternative",
                      "parts": [
                        { "mimeType": "text/plain", "body": { "data": "%s" } },
                        { "mimeType": "text/html", "body": { "data": "%s" } }
                      ]
                    },
                    {
                      "filename": "HDFC_Statement_2026.pdf",
                      "mimeType": "application/pdf",
                      "body": { "attachmentId": "att-hdfc-99", "size": 24000 }
                    }
                  ]
                }
                """.formatted(plain, html);

        var out = MimeEmailExtractor.extract(mapper.readTree(json));
        assertTrue(out.combinedCleanBody().contains("4,250.00 debited at Swiggy"));
        assertEquals(1, out.attachments().size());
        assertEquals("HDFC_Statement_2026.pdf", out.attachments().get(0).fileName());
        assertEquals("att-hdfc-99", out.attachments().get(0).attachmentId());
        assertNotNull(MimeEmailExtractor.decodeBase64Url("%%%corrupt%%%"));
        assertEquals(0, MimeEmailExtractor.decodeBase64Url("%%%corrupt%%%").length);
    }

    private static final class FakeTransport implements GmailApiTransport {
        private final List<String> allIds = new ArrayList<>();
        private final boolean stale404;
        private final ObjectMapper mapper = new ObjectMapper();

        FakeTransport(int totalMessages, boolean stale404) {
            this.stale404 = stale404;
            for (int i = 1; i <= totalMessages; i++) {
                allIds.add("msg-" + i);
            }
        }

        @Override
        public JsonNode getJsonWithRetry(String url, String accessToken) {
            if (url.endsWith("/profile")) {
                return mapper.createObjectNode().put("historyId", "99000");
            }
            int offset = extractOffset(url);
            int end = Math.min(allIds.size(), offset + 500);
            Map<String, Object> body = new HashMap<>();
            List<Map<String, String>> msgs = new ArrayList<>();
            for (int i = offset; i < end; i++) {
                msgs.add(Map.of("id", allIds.get(i)));
            }
            body.put("messages", msgs);
            if (end < allIds.size()) {
                body.put("nextPageToken", "tok-" + end);
            }
            return mapper.valueToTree(body);
        }

        @Override
        public JsonNode getJsonAllow404(String url, String accessToken) {
            if (stale404) {
                throw new StaleHistoryException("HTTP 404 stale");
            }
            String json = """
                    {
                      "historyId": "1055",
                      "history": [
                        {
                          "messagesAdded": [{"message": {"id": "m-new-1"}}, {"message": {"id": "m-new-2"}}],
                          "messagesDeleted": [{"message": {"id": "m-new-1"}}],
                          "labelsAdded": [{"message": {"id": "m-label-1"}}]
                        }
                      ]
                    }
                    """;
            try {
                return mapper.readTree(json);
            } catch (Exception e) {
                throw new IllegalStateException(e);
            }
        }

        @Override
        public byte[] getAttachmentBytes(String accessToken, String messageId, String attachmentId) {
            return new byte[0];
        }

        private static int extractOffset(String url) {
            int idx = url.indexOf("pageToken=tok-");
            if (idx < 0) return 0;
            String rest = url.substring(idx + "pageToken=tok-".length());
            int amp = rest.indexOf('&');
            return Integer.parseInt(amp > 0 ? rest.substring(0, amp) : rest);
        }
    }
}
