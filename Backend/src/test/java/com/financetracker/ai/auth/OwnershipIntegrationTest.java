package com.financetracker.ai.auth;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;

import jakarta.servlet.http.Cookie;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;

/** Cross-user access attempts: every record and account is invisible and immutable to other users. */
@SpringBootTest
@AutoConfigureMockMvc
class OwnershipIntegrationTest extends AuthIntegrationSupport {

  @Test
  void householdMembersAndTheirIncomeAreInvisibleToOtherUsers() throws Exception {
    MockHttpSession alice = newUserSession(uniqueEmail());
    MockHttpSession bob = newUserSession(uniqueEmail());

    MvcResult created = postJson("/api/v1/settings/person",
        Map.of("name", "AliceSpouseUnique", "monthlyIncome", 123456), alice);
    assertThat(created.getResponse().getStatus()).isEqualTo(201);

    String alicesView = mvc.perform(get("/api/v1/settings/persons").session(alice))
        .andReturn().getResponse().getContentAsString();
    String bobsView = mvc.perform(get("/api/v1/settings/persons").session(bob))
        .andReturn().getResponse().getContentAsString();
    assertThat(alicesView).contains("AliceSpouseUnique");
    assertThat(bobsView).doesNotContain("AliceSpouseUnique").doesNotContain("123456");
  }

  @Test
  void userCannotSeeOrModifyAnotherUsersTransactions() throws Exception {
    MockHttpSession alice = newUserSession(uniqueEmail());
    MockHttpSession bob = newUserSession(uniqueEmail());

    MvcResult created = createExpense(alice, "AliceOnlyMerchant");
    assertThat(created.getResponse().getStatus()).isEqualTo(201);
    String txId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.data.id");

    // Bob's list never contains Alice's record.
    MvcResult bobList = mvc.perform(get("/api/v1/transactions").session(bob)).andReturn();
    assertThat(bobList.getResponse().getContentAsString()).doesNotContain(txId, "AliceOnlyMerchant");

    // Bob cannot read, approve, reject, patch, or delete Alice's record by ID: all report not found.
    mvc.perform(get("/api/v1/transactions/" + txId + "/source").session(bob)).andExpect(status().isNotFound());
    assertThat(postJson("/api/v1/transactions/" + txId + "/approve", Map.of(), bob)
        .getResponse().getStatus()).isEqualTo(404);
    assertThat(postJson("/api/v1/transactions/" + txId + "/reject", Map.of(), bob)
        .getResponse().getStatus()).isEqualTo(404);
    Cookie xsrf = xsrfCookie();
    assertThat(mvc.perform(patch("/api/v1/transactions/" + txId).session(bob)
        .cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue())
        .contentType(MediaType.APPLICATION_JSON).content("{\"merchant\":\"Hijack\"}"))
        .andReturn().getResponse().getStatus()).isEqualTo(404);
    assertThat(mvc.perform(delete("/api/v1/transactions/" + txId).session(bob)
        .cookie(xsrf).header("X-XSRF-TOKEN", xsrf.getValue())).andReturn().getResponse().getStatus())
        .isEqualTo(404);

    // Alice's record is intact.
    MvcResult aliceList = mvc.perform(get("/api/v1/transactions").session(alice)).andReturn();
    assertThat(aliceList.getResponse().getContentAsString()).contains("AliceOnlyMerchant");
  }

  @Test
  void userCannotAttachTransactionsToAnotherUsersAccount() throws Exception {
    String aliceEmail = uniqueEmail();
    MockHttpSession bob = newUserSession(uniqueEmail());
    newUserSession(aliceEmail);
    String aliceAccountId = UUID.randomUUID().toString();
    jdbc.update("INSERT INTO accounts (id, name, institution, account_type, current_balance, "
        + "include_in_net_worth, active, owner_user_id) VALUES (?, 'Alice Vault', 'Bank', 'BANK', 1000, TRUE, TRUE, ?)",
        aliceAccountId, userIdByEmail(aliceEmail));

    MvcResult attempt = postJson("/api/v1/transactions",
        Map.of("amount", 5.00, "type", "EXPENSE", "merchant", "Cross", "accountId", aliceAccountId), bob);
    assertThat(attempt.getResponse().getStatus()).isEqualTo(400);
    assertThat(attempt.getResponse().getContentAsString()).contains("Unknown account");
  }

}
