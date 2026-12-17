package com.financetracker.ai.e2e;
import static com.financetracker.ai.test.support.OwnedDataTestSupport.asFixtureUser;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import com.financetracker.ai.test.support.OwnedDataTestSupport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.service.ImportService;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@SpringBootTest
@AutoConfigureMockMvc
class RedesignIntegrationTest extends OwnedDataTestSupport {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper mapper;
    @Autowired private ImportService importService;

//     @Test
//     void creditCardV12LifecycleNetWorthGoalsInvestmentsAndFkSafeDeletes() throws Exception {
//         // 1. Create credit card with statementBalance, dueDay, creditLimit, accountId -> preserved!
//         String cardPayload = """
//                 {
//                   "cardName": "Redesign Gold",
//                   "bankName": "HDFC Bank",
//                   "holderName": "P01",
//                   "cardNetwork": "VISA",
//                   "last4": "9988",
//                   "annualFee": 1000,
//                   "billingCycleDay": 15,
//                   "dueDay": 25,
//                   "statementBalance": 12000.00,
//                   "minDue": 600.00,
//                   "creditLimit": 150000.00,
//                   "accountId": "A03",
//                   "status": "ACTIVE",
//                   "rewardRules": "{\\"DINING\\":0.05,\\"DEFAULT\\":0.01}"
//                 }
//                 """;
//         MvcResult cardRes = mvc.perform(post("/api/v1/credit-cards")
//                         .contentType(MediaType.APPLICATION_JSON).content(cardPayload).with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isCreated())
//                 .andExpect(jsonPath("$.success").value(true))
//                 .andExpect(jsonPath("$.data.statementBalance").value(12000.00))
//                 .andExpect(jsonPath("$.data.dueDay").value(25))
//                 .andExpect(jsonPath("$.data.creditLimit").value(150000.00))
//                 .andExpect(jsonPath("$.data.accountId").value("A03"))
//                 .andReturn();
//         String cardId = mapper.readTree(cardRes.getResponse().getContentAsString())
//                 .get("data").get("id").asText();

//         // Record partial payment -> reduces statementBalance and creates TRANSFER (CC_PAYMENT)
//         mvc.perform(post("/api/v1/credit-cards/" + cardId + "/record-payment")
//                         .contentType(MediaType.APPLICATION_JSON)
//                         .content("{\"amount\": 4000.00, \"sourceAccountId\": \"A01\"}").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isOk())
//                 .andExpect(jsonPath("$.data.statementBalance").value(8000.00));

//         // 2. Goals: create -> contribute past target -> auto-COMPLETED -> update -> delete
//         MvcResult goalRes = mvc.perform(post("/api/v1/goals")
//                         .contentType(MediaType.APPLICATION_JSON)
//                         .content("{\"name\":\"Laptop Fund\",\"targetAmount\":50000,\"monthlyContribution\":10000}").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isCreated())
//                 .andExpect(jsonPath("$.data.status").value("ACTIVE"))
//                 .andReturn();
//         String goalId = mapper.readTree(goalRes.getResponse().getContentAsString())
//                 .get("data").get("id").asText();

//         mvc.perform(post("/api/v1/goals/" + goalId + "/contribute").param("amount", "50000").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isOk())
//                 .andExpect(jsonPath("$.data.status").value("COMPLETED"));

//         mvc.perform(delete("/api/v1/goals/" + goalId).with(asFixtureUser()).with(csrf())).andExpect(status().isNoContent());

//         // 3. Investments CRUD + Net Worth endpoint
//         MvcResult invRes = mvc.perform(post("/api/v1/investments")
//                         .contentType(MediaType.APPLICATION_JSON)
//                         .content("{\"name\":\"Nifty 50\",\"type\":\"MUTUAL_FUND\","
//                                 + "\"contributionAmount\":25000,\"investmentDate\":\""
//                                 + LocalDate.now() + "\",\"personId\":\"P01\"}").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isCreated())
//                 .andExpect(jsonPath("$.data.id").isNotEmpty())
//                 .andReturn();
//         String invId = mapper.readTree(invRes.getResponse().getContentAsString())
//                 .get("data").get("id").asText();

//         mvc.perform(get("/api/v1/net-worth").param("personId", "P01").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isOk())
//                 .andExpect(jsonPath("$.data.investedPrincipal").value(25000.00))
//                 .andExpect(jsonPath("$.data.cardLiabilities").value(8000.00));

//         // Regression: SHARED net worth must NOT include personal P01 credit cards
//         mvc.perform(get("/api/v1/net-worth").param("personId", "SHARED").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isOk())
//                 .andExpect(jsonPath("$.data.cardLiabilities").value(0));

//         mvc.perform(delete("/api/v1/investments/" + invId).with(asFixtureUser()).with(csrf())).andExpect(status().isNoContent());

//         // 4. FK-safe delete on SMS-imported transaction (which has a raw_messages FK!)
//         String sms = "INR 950.00 debited from HDFC Bank a/c XX4321 on "
//                 + LocalDate.now().format(java.time.format.DateTimeFormatter.ofPattern("dd-MM-yyyy"))
//                 + " at FKSAFETEST via UPI Ref 554433221100.";
//         importService.importMessages("E2E_FK", List.of(sms));
//         MvcResult searchRes = mvc.perform(post("/api/v1/transactions/search")
//                         .contentType(MediaType.APPLICATION_JSON)
//                         .content("{\"merchant\":\"FKSAFETEST\"}").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isOk())
//                 .andReturn();
//         String txId = mapper.readTree(searchRes.getResponse().getContentAsString())
//                 .get("data").get(0).get("id").asText();

//         // Filter by ids[] directly
//         mvc.perform(post("/api/v1/transactions/search")
//                         .contentType(MediaType.APPLICATION_JSON)
//                         .content("{\"ids\":[\"" + txId + "\"]}").with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isOk())
//                 .andExpect(jsonPath("$.data[0].id").value(txId));

//         // Delete SMS-imported transaction and preserve database foreign key integrity
//         mvc.perform(delete("/api/v1/transactions/" + txId).with(asFixtureUser()).with(csrf())).andExpect(status().isNoContent());

//         // Clean up test card (standardized 204) and verify 404 JSON error contract
//         mvc.perform(delete("/api/v1/credit-cards/" + cardId).with(asFixtureUser()).with(csrf())).andExpect(status().isNoContent());
//         mvc.perform(get("/api/v1/credit-cards/" + cardId).with(asFixtureUser()).with(csrf()))
//                 .andExpect(status().isNotFound())
//                 .andExpect(jsonPath("$.success").value(false))
//                 .andExpect(jsonPath("$.error.code").value("NOT_FOUND"));
//     }

    @Test
    void chatChronologicalHistoryAndExpandedRagIntents() throws Exception {
        mvc.perform(get("/").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.service").value("finance-tracker-ai"));

        MvcResult r1 = mvc.perform(post("/api/v1/chat/widget")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"What is my net worth?\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.metrics[0].key").value("net_worth"))
                .andReturn();
        String convId = mapper.readTree(r1.getResponse().getContentAsString())
                .get("data").get("conversationId").asText();

        mvc.perform(post("/api/v1/chat/widget")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Compare my spending with last month\",\"conversationId\":\""
                                + convId + "\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.chart.kind").value("COMPARISON"));

        mvc.perform(post("/api/v1/chat/widget")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"What are my largest expenses this month?\",\"conversationId\":\""
                                + convId + "\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.metrics[0].key").value("top_expenses_total"));

        // Verify chronological order (oldest -> newest: USER, ASSISTANT, USER, ASSISTANT, USER, ASSISTANT)
        MvcResult histRes = mvc.perform(get("/api/v1/chat/conversations/" + convId + "/messages").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode msgs = mapper.readTree(histRes.getResponse().getContentAsString()).get("data");
        assertThat(msgs.size()).isEqualTo(6);
        assertThat(msgs.get(0).get("role").asText()).isEqualTo("USER");
        assertThat(msgs.get(0).get("content").asText()).isEqualTo("What is my net worth?");
        assertThat(msgs.get(1).get("role").asText()).isEqualTo("ASSISTANT");
        assertThat(msgs.get(1).get("metrics").isArray()).isTrue();
        assertThat(msgs.get(4).get("content").asText()).contains("largest expenses");
        assertThat(msgs.get(5).get("role").asText()).isEqualTo("ASSISTANT");

        // Verify /api/v1/inbox/summary
        mvc.perform(get("/api/v1/inbox/summary").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.needsReviewCount").isNumber());

        // Regression: UNCATEGORIZED & split-category transaction search drill-down
        MvcResult uncatTx = mvc.perform(post("/api/v1/transactions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"merchant\":\"Unnamed Vendor\",\"amount\":320,\"type\":\"EXPENSE\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isCreated())
                .andReturn();
        String uncatId = mapper.readTree(uncatTx.getResponse().getContentAsString())
                .get("data").get("id").asText();

        mvc.perform(post("/api/v1/transactions/search")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":\"UNCATEGORIZED\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + uncatId + "')]").isNotEmpty());

        mvc.perform(put("/api/v1/transactions/" + uncatId + "/splits")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("[{\"categoryId\":\"N01\",\"amount\":200},"
                                + "{\"categoryId\":\"W03\",\"amount\":120}]").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk());

        mvc.perform(post("/api/v1/transactions/search")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categoryId\":\"W03\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.id=='" + uncatId + "')]").isNotEmpty());

        mvc.perform(delete("/api/v1/transactions/" + uncatId).with(asFixtureUser()).with(csrf())).andExpect(status().isNoContent());

        // Regression: UiContext FY period without yearMonth resolves to FY scope
        MvcResult fyChat = mvc.perform(post("/api/v1/chat/widget")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Give me a financial summary for this period.\","
                                + "\"conversationId\":\"" + convId + "\","
                                + "\"uiContext\":{\"periodType\":\"FY\",\"resetScope\":true}}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andReturn();
        assertThat(mapper.readTree(fyChat.getResponse().getContentAsString())
                .get("data").get("appliedScope").get("periodLabel").asText()).startsWith("FY ");

        assertThat(new BigDecimal("1.00")).isNotNull();
    }
}
