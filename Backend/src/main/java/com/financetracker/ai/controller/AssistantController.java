package com.financetracker.ai.controller;

import com.financetracker.ai.ai.assistant.AssistantService;
import com.financetracker.ai.service.assistant.FinancialAssistantService;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseBody;

@Controller
public class AssistantController {
    private final AssistantService assistant;

    public AssistantController(AssistantService assistant) {
        this.assistant = assistant;
    }

    @PostMapping("/assistant/ask")
    @ResponseBody
    public Map<String, Object> ask(@RequestBody Map<String, String> body) {
        String question = body.getOrDefault("question", "");
        String conversationId = body.get("conversationId");
        FinancialAssistantService.AssistantResponse res = assistant.askDetailed(question, conversationId);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("answer", res.answer());
        out.put("conversationId", res.conversationId());
        out.put("routeType", res.routeType());
        out.put("degradedMode", res.degradedMode());
        out.put("appliedScope", res.appliedScope());
        out.put("metrics", res.metrics());
        out.put("citations", res.citations());
        out.put("chart", res.chart());
        return out;
    }
}
