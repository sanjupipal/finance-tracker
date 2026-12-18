package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.jayway.jsonpath.JsonPath;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MvcResult;

/** End-to-end regressions for budget-overrun insights, cross-user persons and ledger date filters. */
@SpringBootTest
@AutoConfigureMockMvc
class LedgerDefectRegressionIntegrationTest extends AuthIntegrationSupport {

  private String body(MockHttpSession session, String url, int expectedStatus) throws Exception {
    MvcResult result = mvc.perform(get(url).session(session)).andReturn();
    assertThat(result.getResponse().getStatus()).as(url).isEqualTo(expectedStatus);
    return result.getResponse().getContentAsString();
  }

  private String created(MvcResult result) throws Exception {
    assertThat(result.getResponse().getStatus()).isEqualTo(201);
    return JsonPath.read(result.getResponse().getContentAsString(), "$.data.id");
  }

  @Test
  void overrunBudgetStillServesOverviewAndInsights() throws Exception {
    MockHttpSession session = newUserSession(uniqueEmail());
    String month = YearMonth.now().toString();
    assertThat(postJson("/api/v1/budgets",
        Map.of("categoryId", "N01", "yearMonth", month, "budgetAmount", 100), session)
        .getResponse().getStatus()).isEqualTo(200);
    String txId = created(postJson("/api/v1/transactions",
        Map.of("amount", 250, "type", "EXPENSE", "merchant", "Grocer", "categoryId", "N01"), session));

    for (String url : List.of("/api/v1/insights", "/api/v1/dashboard/overview")) {
      String json = body(session, url, 200);
      assertThat(json).contains("BUDGET_ALERT", txId);
    }
  }

  @Test
  void planningIncomeNeverIncludesAnotherUsersHouseholdMembers() throws Exception {
    MockHttpSession alice = newUserSession(uniqueEmail());
    MockHttpSession bob = newUserSession(uniqueEmail());
    created(postJson("/api/v1/settings/person", Map.of("name", "AliceEarner", "monthlyIncome", 91000), alice));
    String url = "/api/v1/budgets/zerobase?yearMonth=" + YearMonth.now();

    Number bobs = JsonPath.read(body(bob, url, 200), "$.data.configuredIncome");
    assertThat(bobs.doubleValue()).isZero();

    created(postJson("/api/v1/settings/person", Map.of("name", "BobEarner", "monthlyIncome", 1500), bob));
    Number bobsOwn = JsonPath.read(body(bob, url, 200), "$.data.configuredIncome");
    Number alices = JsonPath.read(body(alice, url, 200), "$.data.configuredIncome");
    assertThat(bobsOwn.doubleValue()).isEqualTo(1500.0);
    assertThat(alices.doubleValue()).isEqualTo(91000.0);
  }

  @Test
  void transactionCannotBeAttributedToAnotherUsersHouseholdMember() throws Exception {
    MockHttpSession alice = newUserSession(uniqueEmail());
    MockHttpSession bob = newUserSession(uniqueEmail());
    String alicePerson = created(postJson("/api/v1/settings/person",
        Map.of("name", "AliceMember", "monthlyIncome", 10), alice));
    Map<String, Object> expense = Map.of("amount", 5, "type", "EXPENSE", "personId", alicePerson);

    assertThat(postJson("/api/v1/transactions", expense, bob).getResponse().getStatus()).isEqualTo(400);
    assertThat(postJson("/api/v1/transactions", expense, alice).getResponse().getStatus()).isEqualTo(201);
  }

  @Test
  void ledgerSearchFiltersByInclusiveDateRange() throws Exception {
    MockHttpSession session = newUserSession(uniqueEmail());
    for (String date : List.of("2026-02-28T23:59:59", "2026-03-01T00:00:00",
        "2026-03-31T23:59:59.500", "2026-04-01T00:00:00")) {
      created(postJson("/api/v1/transactions",
          Map.of("amount", 10, "type", "EXPENSE", "merchant", "AT " + date, "txDate", date), session));
    }

    assertThat(search(session, Map.of("fromDate", "2026-03-01", "toDate", "2026-03-31", "limit", 50)))
        .containsExactlyInAnyOrder("AT 2026-03-01T00:00:00", "AT 2026-03-31T23:59:59.500");
    assertThat(search(session, Map.of("fromDate", "2026-04-01", "limit", 50)))
        .containsExactly("AT 2026-04-01T00:00:00");
    assertThat(search(session, Map.of("toDate", "2026-02-28", "limit", 50)))
        .containsExactly("AT 2026-02-28T23:59:59");
    assertThat(postJson("/api/v1/transactions/search", Map.of("fromDate", "01-03-2026"), session)
        .getResponse().getStatus()).isEqualTo(400);
  }

  private List<String> search(MockHttpSession session, Map<String, Object> filter) throws Exception {
    MvcResult result = postJson("/api/v1/transactions/search", filter, session);
    assertThat(result.getResponse().getStatus()).isEqualTo(200);
    return JsonPath.read(result.getResponse().getContentAsString(), "$.data[*].merchant");
  }
}
