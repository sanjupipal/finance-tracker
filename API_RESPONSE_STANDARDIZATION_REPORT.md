# API Response Standardization Report

**Date:** 2026-12-12  

---

## 1. Unified Response Envelope Contract

Created [ApiResponse.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/dto/ApiResponse.java) (`@JsonInclude(Include.NON_NULL)`) and [ApiResponseAdvice.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/config/ApiResponseAdvice.java) (`@RestControllerAdvice`):

### Success Contract (`/api/v1/**` & `/`)
```json
{
  "success": true,
  "message": "OK",
  "data": { "...": "..." },
  "timestamp": "2026-12-12T15:12:33.479536229Z"
}
```
- `204 No Content`, empty `Void` bodies, binary `Resource`/`byte[]` responses, and the preserved pre-existing `POST /assistant/ask` flat JSON contract pass through untouched.

### Failure Contract (`GlobalExceptionHandler` + `ApiTokenAuthFilter`)
```json
{
  "success": false,
  "message": "Credit card not found: nonexistent-id",
  "error": {
    "code": "NOT_FOUND",
    "details": ["Credit card not found: nonexistent-id"]
  },
  "timestamp": "2026-12-12T15:12:33.776317562Z"
}
```

---

## 2. HTML Responses Eliminated & HTTP Status Standardization

- **Zero Backend HTML Pages:** Deleted `HomeController`, `DashboardController`, `AppPageController`, `ActionController` (including `POST /import/paste|upload` returning HTML directly and `POST /transactions/{id}/delete` returning `204` to a form submit) and replaced `GET /` with JSON [RootController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/RootController.java).
- **No Whitelabel HTML Error Pages:** Expanded [GlobalExceptionHandler.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/exception/GlobalExceptionHandler.java) to handle:
  - `MethodArgumentNotValidException` → `400` (`VALIDATION_ERROR` + field details)
  - `IllegalArgumentException`, `ConstraintViolationException`, `HandlerMethodValidationException`, `HttpMessageNotReadableException`, `MissingServletRequestParameterException`, `MethodArgumentTypeMismatchException`, `DateTimeParseException` → `400` (`BAD_REQUEST` / `INVALID_DATE_FORMAT`)
  - `ResourceNotFoundException`, `NoSuchElementException`, `NoResourceFoundException` → `404` (`NOT_FOUND` JSON body)
  - `HttpRequestMethodNotSupportedException` → `405` (`METHOD_NOT_ALLOWED`)
  - `MaxUploadSizeExceededException` → `413` (`PAYLOAD_TOO_LARGE`)
  - `PdfPasswordException` → `422` (`PDF_PASSWORD_REQUIRED` / `INVALID_PDF_PASSWORD` with `errorCode` preserved)
  - `IllegalStateException` → `422` (`BUSINESS_RULE_VIOLATION`)
  - Uncaught `Exception` → `500` (`INTERNAL_ERROR` safe message)
- **Resource Creation `201 Created`:** Updated `POST` handlers for transactions, persons, accounts, rules, investments, goals, bills, and credit cards to return HTTP `201 Created`.
- **`DELETE` `204 No Content`:** Updated `DELETE /api/v1/credit-cards/{id}` ([CreditCardController.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/controller/api/CreditCardController.java)) from `200` `{"status":"SUCCESS"}` to `204 No Content`, aligning all `DELETE` endpoints; missing IDs return `404` JSON instead of empty `404` bodies.
- **Removed Ad-Hoc Error Payloads:** Replaced inline `ResponseEntity.badRequest().body(Map.of("error", ...))` in `ApiController.importFileSync` with `IllegalArgumentException`, removed manual `500` catch-mask in `FloatingChatController`, and normalized `401`/`503` JSON responses in [ApiTokenAuthFilter.java](file:///home/sanju/Desktop/Fnc-app/src/main/java/com/financetracker/ai/config/ApiTokenAuthFilter.java).

---

## 3. Frontend Client Contract Alignment

- Updated [client.ts](file:///home/sanju/Desktop/Fnc-app/frontend/src/services/http/client.ts) (`unwrapResponse` & `extractServerMessage`) so all API modules seamlessly unwrap `{ success: true, data }` while remaining compatible with flat responses and extracting structured `error.details` on failures.
- Typed `ZeroBaseResponse` in [budgets.ts](file:///home/sanju/Desktop/Fnc-app/frontend/src/services/api/budgets.ts) and removed the unsafe `as Record<string, number>` cast in [BudgetsPanel.tsx](file:///home/sanju/Desktop/Fnc-app/frontend/src/features/planning/BudgetsPanel.tsx).
