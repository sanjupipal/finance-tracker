package com.financetracker.ai.dto;

import java.util.List;
import java.util.Map;

public record CategorySpendResponse(String yearMonth, List<Map<String, Object>> breakdown) {}
