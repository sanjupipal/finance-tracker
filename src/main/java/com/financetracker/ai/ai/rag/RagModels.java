package com.financetracker.ai.ai.rag;

import java.util.List;

public final class RagModels {
    private RagModels() {}

    public record AppliedScope(
            String periodLabel,
            String startDate,
            String endDate,
            String personId,
            List<String> excludedTypes,
            String statusFilter) {}

    public record MetricItem(String key, String label, String value, String currency) {}

    public record TxCitation(
            String id,
            String txDate,
            String merchant,
            String amount,
            String type,
            String categoryName) {}

    public record DocCitation(
            String docId,
            String chunkId,
            String sourceProvider,
            String documentType,
            String title,
            String snippet,
            double score) {}

    public record Citations(List<TxCitation> transactions, List<DocCitation> documents) {}

    public record ChartSeriesPoint(String label, double value) {}

    public record ChartData(String kind, List<ChartSeriesPoint> series) {}

    public record RagOutcome(
            String routeType,
            String deterministicSummary,
            String evidenceContext,
            AppliedScope appliedScope,
            List<MetricItem> metrics,
            Citations citations,
            ChartData chart,
            ConversationFilterState updatedFilterState) {}
}
