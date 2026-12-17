package com.financetracker.ai.ai.opencode;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestTemplate;

class OpenCodeApiClientTest {

    @Test
    void chatReturnsAssistantTextAndCleansUpSession() {
        RestTemplate restTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(restTemplate).build();

        server.expect(requestTo("http://localhost:4096/session"))
                .andRespond(withSuccess("{\"id\":\"ses_1\"}", MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://localhost:4096/experimental/tool/ids"))
                .andRespond(withSuccess("[\"bash\",\"read\",\"edit\"]", MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://localhost:4096/session/ses_1/message"))
                .andRespond(withSuccess(
                        "{\"info\":{\"id\":\"msg_1\"},"
                                + "\"parts\":[{\"type\":\"text\",\"text\":\"Your income is ₹50000.\"}]}",
                        MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://localhost:4096/session/ses_1"))
                .andRespond(withSuccess("true", MediaType.APPLICATION_JSON));

        OpenCodeApiClient client = new OpenCodeApiClient(
                "http://localhost:4096", "ollama/qwen:latest",
                "opencode", "", 5, 120, false,
                restTemplate.getRequestFactory());

        String answer = client.chat("You are a finance assistant.", "What is my income?");

        assertThat(answer).isEqualTo("Your income is ₹50000.");
        server.verify();
    }

    @Test
    void chatReturnsNullOnServerError() {
        RestTemplate restTemplate = new RestTemplate();
        MockRestServiceServer server = MockRestServiceServer.bindTo(restTemplate).build();

        server.expect(requestTo("http://localhost:4096/session"))
                .andRespond(withSuccess("{\"id\":\"ses_2\"}", MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://localhost:4096/experimental/tool/ids"))
                .andRespond(withSuccess("[\"bash\",\"read\"]", MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://localhost:4096/session/ses_2/message"))
                .andRespond(withSuccess(
                        "{\"info\":{\"error\":{\"name\":\"APIError\","
                                + "\"data\":{\"message\":\"model not found\"}}},\"parts\":[]}",
                        MediaType.APPLICATION_JSON));

        server.expect(requestTo("http://localhost:4096/session/ses_2"))
                .andRespond(withSuccess("true", MediaType.APPLICATION_JSON));

        OpenCodeApiClient client = new OpenCodeApiClient(
                "http://localhost:4096", "", "opencode", "", 5, 120, false,
                restTemplate.getRequestFactory());

        assertThat(client.chat(null, "hello")).isNull();
        server.verify();
    }
}
