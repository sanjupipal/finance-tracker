# 07. Indian Bank PDF e-Statement Password Research

**Date:** 2026-12-13  
**Policy:** Per prompt rules, bank PDF password rules are **never** hardcoded globally without user awareness or unverified guesses. Where an institution's e-statement email itself or official documentation defines a pattern, the UI documents it transparently with confidence level and lets the user explicitly configure **Manual Password**, **Documented Template** (user supplies only required pattern inputs encrypted at rest), or **Email-Instruction Hint**.

---

## Observed Bank PDF Password Conventions

| Institution | Statement Type | Documented Pattern | Example | Confidence | Notes / Alternate Rule |
|---|---|---|---|---|---|
| **HDFC Bank** | Savings / Current | **Customer ID** (8–9 digit CustID) | `12345678` | HIGH | Explicitly written in HDFC e-statement email body |
| **HDFC Bank** | Credit Card | First 4 letters of Name (UPPERCASE) + Last 4 digits of Card (`MMYY` variant exists on older cards) | `RAHU1234` | HIGH | HDFC NetBanking & e-statement instruction note |
| **ICICI Bank** | Savings / Current | First 4 letters of Name (lowercase) + `DDMM` of DOB, OR `DDMMYYYY` on certain iMobile downloads | `rahu1508` / `15081992` | MEDIUM-HIGH | Accompanied by instruction banner inside ICICI email |
| **ICICI Bank** | Credit Card | First 4 letters of Name (lowercase) + `DDMM`, OR last 4 card digits (varies by period) | `rahu1508` | MEDIUM-HIGH | Check email instruction text when configured |
| **State Bank of India (SBI)** | Savings (OnlineSBI / YONO) | Last 5 digits of registered mobile + `DDMMYY` (OnlineSBI) OR `DDMMYYYY` / Account Number variants | `54321150892` | MEDIUM | SBI varies by portal (`OnlineSBI` vs `YONO PDF`) |
| **SBI Card** | Credit Card | `DDMMYYYY` + last 4 digits of Card OR First 4 UPPERCASE + `DDMM` (legacy) | `150819921234` | HIGH | Stated directly on SBI Card monthly statement email |
| **Axis Bank** | Savings & Credit Card | First 4 letters of Name (UPPERCASE) + `DDMM` | `ROHA1506` | HIGH | Consistent across Axis savings & card PDFs |
| **Kotak Mahindra Bank** | Savings / Current | **CRN** (8–9 digit Customer Relationship Number) | `98765432` | HIGH | Alternative loan/corporate uses `DDMMYYYY` |
| **Punjab National Bank (PNB)** | Savings / CC | Full **Account Number** OR `DDMMYYYY`; CC: First 4 lowercase + `DDMM`/`DDMMYYYY` | `0123000100123456` | MEDIUM | Prefer manual config or email instruction check |
| **Bank of Baroda (BOB)** | Savings / Current | `DDMMYYYY` (DOB), sometimes CustID or Mobile or Name4+DDMM | `15081992` | MEDIUM | Verify email body instructions |
| **Canara Bank** | Savings / Card | `DDMMYYYY` (ai1/NetBanking) or Account Number; Card: Name4 CAPS + `DDMM` | `09061992` | MEDIUM-HIGH | Legacy Syndicate accounts may differ |
| **IDFC FIRST Bank** | Savings & Credit Card | `DDMMYYYY` (8-digit DOB) | `19091994` | HIGH | Standard 8-digit DOB format |
| **IndusInd Bank** | Savings / Current | First 4 letters of Name (UPPERCASE) + `DDMM` (alt: 8-digit Customer ID) | `NARE1509` | HIGH | Verified against `indusind.bank.in` |
| **Yes Bank** | Savings / Current | **Customer ID (CIF) + `DDMMYYYY`** (no spaces) | `87654321003041987` | HIGH | Combined 17-char format |
| **Federal Bank** | Savings / Current | First 4 letters of Name (UPPERCASE) + `DDMM` | `ANUT1009` | HIGH | Verified against `federal.bank.in` |
| **Indian Bank** | Savings / Current | **Customer ID** or **Account Number** or `DDMMYYYY` | `123456789` | LOW-MEDIUM | Portal-dependent; recommend Manual Password mode |

---

## Vault Design Takeaways

1. Because **variants exist across legacy/portal downloads** (e.g., SBI OnlineSBI vs YONO, ICICI old vs new), the Password Vault supports:
   - **`MANUAL`**: User enters exact PDF password (stored AES-256-GCM encrypted with `APP_DOCUMENT_PASSWORD_KEY`).
   - **`DOCUMENTED_TEMPLATE`**: User selects a documented template key (e.g., `NAME4_UPPER_DDMM`, `NAME4_LOWER_DDMM`, `DOB_DDMMYYYY`, `HDFC_CUST_ID`, `KOTAK_CRN`, `YES_CIF_DOB`, `NAME4_UPPER_CARD4`) and supplies the resolved/template secret encrypted at rest.
   - **`EMAIL_HINT`**: Reads non-secret instruction cues from the bank email body (e.g. "first 4 letters of name + DDMM") to match the right user-configured vault entry — **never guesses arbitrarily** and **stops cleanly** after `max_attempts` failures to prevent unnecessary lockouts.
2. Users can configure per **Bank / Issuer + Statement Kind (`BANK` | `CREDIT_CARD`) + optional Account/Card Last4** so multiple cards or joint family accounts unlock seamlessly.
