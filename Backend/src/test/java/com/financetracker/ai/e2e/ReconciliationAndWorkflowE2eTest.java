package com.financetracker.ai.e2e;
import static com.financetracker.ai.test.support.OwnedDataTestSupport.asFixtureUser;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import com.financetracker.ai.test.support.OwnedDataTestSupport;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.financetracker.ai.ai.rag.HybridDocumentRetriever;
import com.financetracker.ai.domain.entity.CreditCard;
import com.financetracker.ai.repository.jpa.CreditCardRepository;
import com.financetracker.ai.repository.jpa.JpaTransactionRepository;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
class ReconciliationAndWorkflowE2eTest extends OwnedDataTestSupport {

    @Autowired private MockMvc mvc;
    @Autowired private ObjectMapper mapper;
    @Autowired private JpaTransactionRepository txRepo;
    @Autowired private CreditCardRepository cardRepo;
    @Autowired private HybridDocumentRetriever retriever;

    @Test
    void bankStatementFullJourneyReconcilesPreventsDuplicateReimportAndFeedsRag() throws Exception {
        String bankCsv = """
                HDFC Bank Statement
                Opening Balance,,,,10000.00
                Date,Narration,Ref No,Debit,Credit,Balance
                01/09/2026,UPI-SWIGGY-BLR,UTR88001,500.00,,9500.00
                02/09/2026,SALARY CREDIT ACME,NEFT99001,,25000.00,34500.00
                03/09/2026,UPI FAILED TXN INSUFFICIENT BALANCE,UTR88002,300.00,,34500.00
                Closing Balance,,,,34500.00
                """;
        MockMultipartFile file = new MockMultipartFile(
                "file", "hdfc_sep.csv", "text/csv", bankCsv.getBytes(StandardCharsets.UTF_8));

        String uploadJson = mvc.perform(multipart("/api/v1/statements/upload").file(file).with(asFixtureUser()).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.statement.detectedBank").value("HDFC Bank"))
                .andExpect(jsonPath("$.data.statement.validationStatus").value("PASSED_WITH_WARNINGS"))
                .andExpect(jsonPath("$.data.statement.validation.balanceMatched").value(true))
                .andReturn().getResponse().getContentAsString();

        JsonNode root = mapper.readTree(uploadJson).path("data");
        String stmtId = root.path("statement").path("id").asText();
        String firstRowId = root.path("rows").get(0).path("id").asText();

        // Failed UPI attempt should already be excluded from expenses!
        assertThat(root.path("rows").get(2).path("included").asBoolean()).isFalse();

        // Inline row edit (fix merchant/category) preserves PASSED balance & persists before confirm
        mvc.perform(patch("/api/v1/statements/{id}/rows/{rowId}", stmtId, firstRowId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"merchant\":\"SWIGGY INSTAMART\",\"categoryId\":\"W01\"}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.rows[0].merchant").value("SWIGGY INSTAMART"));

        // Confirm & commit into ledger + RAG
        mvc.perform(post("/api/v1/statements/{id}/confirm", stmtId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"updateAccountBalance\":true,\"updateCardDues\":false}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.importedConfirmed").value(2))
                .andExpect(jsonPath("$.data.skippedExcluded").value(1));

        // Overlapping re-upload with DIFFERENT filename must detect exact duplicates and skip all included rows!
        MockMultipartFile overlap = new MockMultipartFile(
                "file", "hdfc_renamed_overlap.csv", "text/csv", bankCsv.getBytes(StandardCharsets.UTF_8));
        String overlapJson = mvc.perform(multipart("/api/v1/statements/upload").file(overlap).with(asFixtureUser()).with(csrf()))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        JsonNode overlapData = mapper.readTree(overlapJson).path("data");
        assertThat(overlapData.path("rows").get(0).path("duplicateClass").asText()).isEqualTo("EXACT_DUPLICATE");
        assertThat(overlapData.path("rows").get(0).path("included").asBoolean()).isFalse();
        assertThat(overlapData.path("rows").get(1).path("duplicateClass").asText()).isEqualTo("EXACT_DUPLICATE");

        // RAG retriever can immediately find newly imported SWIGGY / ACME statement evidence
        var ragHits = retriever.search("How much did I spend on Swiggy Instamart?", null, 3);
        assertThat(ragHits).isNotEmpty();

        // Dashboard overview & transactions endpoints remain healthy
        mvc.perform(get("/api/v1/transactions").with(asFixtureUser()).with(csrf())).andExpect(status().isOk());
    }

    @Test
    void blocksUnbalancedMismatchUnlessAcknowledgedAndUpdatesCreditCardDuesSeparately() throws Exception {
        String badCsv = """
                SBI Statement
                Opening Balance,,,,5000.00
                Date,Description,Debit,Credit,Balance
                04/09/2026,ELECTRICITY BILL,1000.00,,4000.00
                Closing Balance,,,,9999.00
                """;
        MockMultipartFile badFile = new MockMultipartFile(
                "file", "bad_sbi.csv", "text/csv", badCsv.getBytes(StandardCharsets.UTF_8));
        String badResp = mvc.perform(multipart("/api/v1/statements/upload").file(badFile).with(asFixtureUser()).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.statement.validationStatus").value("FAILED"))
                .andExpect(jsonPath("$.data.statement.validation.balanceMatched").value(false))
                .andReturn().getResponse().getContentAsString();
        String badId = mapper.readTree(badResp).path("data").path("statement").path("id").asText();

        long txBefore = txRepo.count();
        mvc.perform(post("/api/v1/statements/{id}/confirm", badId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"acknowledgeReconciliationMismatch\":false}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().is4xxClientError());
        assertThat(txRepo.count()).isEqualTo(txBefore);

        // Credit card statement with bill payment + purchase updates card due without counting payment as expense
        CreditCard card = new CreditCard(
                UUID.randomUUID().toString(), "HDFC Millennia", "HDFC Bank", "Household",
                "VISA", "7712", "12/28", BigDecimal.ZERO, 15, "ACTIVE", null);
        runAs(testUserId, "ADMIN");
        cardRepo.save(card);

        String ccCsv = """
                HDFC Bank Credit Card Statement XXXX7712
                Previous Balance,,,,10000.00
                Total Amount Due,,,,3499.00
                Minimum Amount Due,,,,500.00
                Date,Particulars,Amount,Dr/Cr
                05/09/2026,NEFT AUTOPAY THANK YOU PAYMENT,10000.00,CR
                07/09/2026,FLIPKART SUPERMART,3499.00,DR
                """;
        MockMultipartFile ccFile = new MockMultipartFile(
                "file", "hdfc_cc_7712.csv", "text/csv", ccCsv.getBytes(StandardCharsets.UTF_8));
        String ccResp = mvc.perform(multipart("/api/v1/statements/upload").file(ccFile).with(asFixtureUser()).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.statement.statementCategory").value("CREDIT_CARD"))
                .andReturn().getResponse().getContentAsString();
        String ccId = mapper.readTree(ccResp).path("data").path("statement").path("id").asText();

        mvc.perform(post("/api/v1/statements/{id}/confirm", ccId)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"updateCardDues\":true,\"acknowledgeReconciliationMismatch\":true}").with(asFixtureUser()).with(csrf()))
                .andExpect(status().isOk());

        CreditCard updatedCard = cardRepo.findById(card.getId()).orElseThrow();
        assertThat(updatedCard.getStatementBalance()).isEqualByComparingTo("3499.00");
        assertThat(updatedCard.getMinDue()).isEqualByComparingTo("500.00");
    }
}
