package com.financetracker.ai.service;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

/** DTO contracts and documented Indian banking PDF password template catalog (never contains plaintext secrets). */
public final class BankPdfPasswordDtos {

    private BankPdfPasswordDtos() {}

    public record VaultStatusDto(
            boolean configured,
            int activeKeyVersion,
            long totalRules,
            long lockedRules) {}

    public record BankPasswordView(
            String id,
            String personId,
            String bankKey,
            String bankDisplayName,
            String statementKind,
            String accountLast4,
            String passwordMode,
            String templateCode,
            String maskedHint,
            int keyVersion,
            boolean enabled,
            int failedAttempts,
            int maxAttempts,
            boolean locked,
            String lockedUntil,
            String lastUsedAt,
            String lastStatus) {}

    public record SavePasswordRequest(
            String personId,
            @NotBlank String bankKey,
            @NotBlank String bankDisplayName,
            String statementKind,
            String accountLast4,
            String passwordMode,
            String templateCode,
            @NotBlank String secretPassword,
            Integer maxAttempts) {}

    public record UpdatePasswordRequest(
            String personId,
            String statementKind,
            String accountLast4,
            String passwordMode,
            String templateCode,
            String secretPassword,
            Boolean enabled,
            Boolean resetLock) {}

    public record TemplateCatalogItem(
            String bankKey,
            String bankDisplayName,
            String statementKind,
            String templateCode,
            String patternLabel,
            String exampleFormat,
            String confidence) {}

    public static List<TemplateCatalogItem> templateCatalog() {
        return List.of(
                new TemplateCatalogItem("HDFC", "HDFC Bank", "BANK", "HDFC_CUST_ID",
                        "Customer ID (8-9 digits)", "12345678", "HIGH"),
                new TemplateCatalogItem("HDFC", "HDFC Credit Card", "CREDIT_CARD", "NAME4_UPPER_CARD4",
                        "First 4 letters of Name (UPPERCASE) + Last 4 card digits", "RAHU1234", "HIGH"),
                new TemplateCatalogItem("ICICI", "ICICI Bank", "BANK", "NAME4_LOWER_DDMM",
                        "First 4 letters of Name (lowercase) + DDMM (DOB)", "rahu1508", "MEDIUM_HIGH"),
                new TemplateCatalogItem("SBI", "SBI Card", "CREDIT_CARD", "DOB_DDMMYYYY_CARD4",
                        "DDMMYYYY (DOB) + Last 4 card digits", "150819921234", "HIGH"),
                new TemplateCatalogItem("AXIS", "Axis Bank", "BANK", "NAME4_UPPER_DDMM",
                        "First 4 letters of Name (UPPERCASE) + DDMM (DOB)", "ROHA1506", "HIGH"),
                new TemplateCatalogItem("KOTAK", "Kotak Mahindra Bank", "BANK", "KOTAK_CRN",
                        "CRN (Customer Relationship Number)", "98765432", "HIGH"),
                new TemplateCatalogItem("IDFC_FIRST", "IDFC FIRST Bank", "BANK", "DOB_DDMMYYYY",
                        "Date of Birth DDMMYYYY", "19091994", "HIGH"),
                new TemplateCatalogItem("INDUSIND", "IndusInd Bank", "BANK", "NAME4_UPPER_DDMM",
                        "First 4 letters of Name (UPPERCASE) + DDMM (DOB)", "NARE1509", "HIGH"),
                new TemplateCatalogItem("YES_BANK", "Yes Bank", "BANK", "YES_CIF_DOB",
                        "Customer ID (CIF) + DDMMYYYY", "87654321003041987", "HIGH"),
                new TemplateCatalogItem("FEDERAL", "Federal Bank", "BANK", "NAME4_UPPER_DDMM",
                        "First 4 letters of Name (UPPERCASE) + DDMM (DOB)", "ANUT1009", "HIGH")
        );
    }
}
