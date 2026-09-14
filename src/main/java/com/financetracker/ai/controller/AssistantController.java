package com.financetracker.ai.controller;

import com.financetracker.ai.ai.assistant.AssistantService;
import java.util.Map;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseBody;

@Controller
public class AssistantController {
    private final AssistantService assistant;
    public AssistantController(AssistantService assistant) { this.assistant = assistant; }

    @PostMapping("/assistant/ask")
    @ResponseBody
    public Map<String, String> ask(@RequestBody Map<String, String> body) {
        return Map.of("answer", assistant.ask(body.getOrDefault("question", "")));
    }
}
