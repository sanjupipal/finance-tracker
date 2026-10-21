package com.financetracker.ai.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

@SpringBootTest
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class MailboxServiceTest {

    @Autowired private MailboxService mailboxService;

    @Test
    void getStatusReturnsDisconnectedWhenNotConnected() {
        Map<String, Object> status = mailboxService.getStatus("GMAIL");
        assertThat(status.get("connected")).isEqualTo(false);
        assertThat(status.get("status")).isEqualTo("DISCONNECTED");
    }

    @Test
    void connectAndSyncWorkflow() {
        Map<String, Object> connStatus = mailboxService.connect("GMAIL", "test-auth-code", "user@gmail.com");
        assertThat(connStatus.get("connected")).isEqualTo(true);
        assertThat(connStatus.get("providerAccountId")).isEqualTo("user@gmail.com");

        Map<String, Object> syncResult = mailboxService.sync("GMAIL");
        assertThat(syncResult.get("status")).isEqualTo("SUCCESS");
        assertThat((Integer) syncResult.get("messagesDiscovered")).isGreaterThan(0);

        List<?> docs = mailboxService.listDocuments();
        assertThat(docs).isNotEmpty();

        mailboxService.disconnect("GMAIL");
        Map<String, Object> statusAfterDisc = mailboxService.getStatus("GMAIL");
        assertThat(statusAfterDisc.get("connected")).isEqualTo(false);
    }

    @Test
    void syncThrowsWhenNotConnected() {
        assertThatThrownBy(() -> mailboxService.sync("GMAIL"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Mailbox is not connected");
    }
}
