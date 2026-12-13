# API Response & Architecture Audit — Phase 1

**Scope:** 13 Controllers, 117 endpoint mappings, `GlobalExceptionHandler`, `ApiTokenAuthFilter`, Bean Validation, and frontend `client.ts` contract alignment.

---

## 1. Endpoint Surface Breakdown

| Surface | Count | Response Style | Notes |
|---|---:|---|---|
| `@RestController` `/api/v1/**` | 90 | Flat DTOs, `List<DTO>`, `Map<String, Object>`, `204` void | Primary SPA + Android SMS contract |
| `AssistantController` (`POST /assistant/ask`) | 1 | Flat `LinkedHashMap` JSON | Pre-existing preserved endpoint (`AGENTS.md`) |
| `OAuthCallbackController` | 2 paths (`1` method) | `302` redirect to React `/mailbox` | Intentional browser OAuth redirect |
| Thymeleaf `@Controller` (`Home`, `Dashboard`, `AppPage`, `Action`) | 23 | `200` HTML / `302` redirect / `204` POST delete | Legacy SSR layer duplicating SPA |

---

## 2. Backend HTML & Presentation Leaks Identified

1. **HTML returned directly from `POST` handlers:** `ActionController.importPaste` (`L80-87`) and `ActionController.importUpload` (`L89-95`) return Thymeleaf HTML view `"import/index"` (HTTP 200) directly.
2. **Mixed HTTP semantics in SSR controller:** `AppPageController.deleteTransaction` (`POST /transactions/{id}/delete`) returns `ResponseEntity<Void>` (`204`) to an HTML `<form method="post">`.
3. **Whitelabel HTML `/error` exposure:** Unhandled runtime/request exceptions (e.g., `HttpMessageNotReadableException`, `MissingServletRequestParameterException`, `MethodArgumentTypeMismatchException`, `NoSuchElementException`, `MaxUploadSizeExceededException`, `HttpRequestMethodNotSupportedException`, uncaught `Exception`) fall through to Spring Boot's `/error` (`BasicErrorController`), returning inconsistent Spring default JSON or Whitelabel HTML instead of standardized `GlobalExceptionHandler` JSON.
4. **AI/RAG HTML safety check (PASS):** `DocumentIndexingService.sanitizeUntrustedText` strips `<script>`/`<style>`/HTML tags at ingest, `FinancialAssistantService` escapes `<untrusted_evidence>` fences in prompts, and `NumericGroundingVerifier` blocks HTML/code in model outputs.

---

## 3. Error & Validation Contract Inconsistencies

| Finding | Location | Current Behavior | Target Standardization |
|---|---|---|---|
| Non-standard error JSON in controller | `ApiController.java:234` (`importFileSync`) | Returns `{"error": "Content is required"}` (no `"success": false`) | Throw `IllegalArgumentException` -> handled by `GlobalExceptionHandler` |
| Empty 404 bodies | `CreditCardController.java:46,62,71` | Returns `404` empty body | Throw `ResourceNotFoundException` or return standard error JSON body (`404`) |
| Missing 404 status mapping | Domain services (`"not found"`) | Throws `IllegalArgumentException` -> HTTP `400` instead of `404` | Add `ResourceNotFoundException` -> HTTP `404` `{"success": false, ...}` (preserving existing tests that check non-404 where applicable, or mapping missing IDs cleanly) |
| Catch-all missing in `GlobalExceptionHandler` | `GlobalExceptionHandler.java` | Unhandled malformed JSON / missing param / type mismatch / generic `Exception` hit `/error` HTML or Spring default JSON | Add `@ExceptionHandler` methods for `HttpMessageNotReadableException` (`400`), `MissingServletRequestParameterException` (`400`), `MethodArgumentTypeMismatchException` (`400`), `HttpRequestMethodNotSupportedException` (`405`), `MaxUploadSizeExceededException` (`413`), `NoSuchElementException`/`ResourceNotFoundException` (`404`), and catch-all `Exception` (`500`) |
| Unvalidated DTOs / Maps | `AccountService.UpdateBalanceRequest`, `ApiController.importPaste/importFileSync/importSettingsJson`, `AssistantController.ask` | Raw `Map` or unannotated record | Add Bean Validation DTOs / `@Valid` where safe |
| Error shape alignment (`client.ts`) | `frontend/src/services/http/client.ts:29-51` | Reads `parsed.error`, `parsed.message`, `parsed.errors` on `< 500` | Support structured `error: { code, details }` as well as `error`/`errors` cleanly |
| `CreditCardController` `DELETE` status | `CreditCardController.java:65-72` | Returns `200` `{"status":"SUCCESS"}` while other `DELETE` endpoints return `204` | Standardize or verify test expectation (`RedesignIntegrationTest:133` currently checks `status().isOk()` — update both cleanly!) |
| Success envelope compatibility | All `/api/v1/**` REST APIs | Flat DTOs / lists (tested by `FinancePlatformE2eTest`, `RedesignIntegrationTest`, `android-sms-sync`, and React `frontend/src/services/api/*`) | Standardize **untyped `Map` controllers -> strongly typed Record DTOs**, fix HTTP status codes (`201` on resource creation where appropriate or align consistently with client/tests), and enrich `GlobalExceptionHandler` JSON error contracts (`{ success: false, message, error: { code, details }, errorCode, error, errors, timestamp }`) cleanly without breaking existing clients! |

---

## 4. Controller Purity Violations (Business Logic & Direct Persistence in Controllers)

- **`HealthController` (`L14,22`):** Injects `JdbcTemplate` and runs `"SELECT 1"` directly inside controller.
- **`WealthApiController` (`L46-48,73-85`):** Injects `JpaTransactionRepository`, `DuplicateCandidateRepository`, `MailboxConnectionRepository` directly; fetches full lists to count review/duplicate/mailbox attention items in controller.
- **`LedgerApiController` (`L47,84,95,105,145-149`):** Injects `TagRepository` directly; resolves `YearMonth.now()` & `PeriodRange.resolve(...)` inside controller.
- **`CreditCardController` (`L50-63,87-98`):** Maps `CreditCard` JPA entities in controller `toEntity(...)`; `CreditCardService` accepts & returns JPA entities instead of DTOs.
- **`FloatingChatController` (`L56-72`):** Consumes `ChatMessage` JPA entities and parses `metadataJson` via `ObjectMapper` inside controller.
- **`DashboardController` (`L20`):** Calls `FinanceEngine` directly instead of `DashboardService`.
- **`ApiController` (`L203,221,264-270`):** Splits messages & aggregates multi-service briefing directly inside controller.
- **`ActionController` (`L31,35,44-45`):** Unused `JdbcTemplate` and `ReferenceRepository` constructor dependencies.
