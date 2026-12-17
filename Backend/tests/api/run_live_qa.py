#!/usr/bin/env python3
"""
Live QA verification suite against deployed Finance Tracker AI (http://localhost:8080 & http://localhost:3000).
Exercises Phase 4 (API/Integration), Phase 5 (DB Integrity & Balance Math), Phase 6 (Security),
and Phase 7 (Performance & Concurrency). Outputs JSON + readable pass/fail summary.
"""

import concurrent.futures
import io
import json
import os
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

FRONTEND_URL = os.environ.get("QA_FRONTEND_URL", "http://localhost:3000")
BACKEND_URL = os.environ.get("QA_BACKEND_URL", "http://localhost:8080")

RESULTS = []


def record(suite, name, passed, detail="", latency_ms=None):
    RESULTS.append({
        "suite": suite,
        "name": name,
        "passed": passed,
        "detail": detail,
        "latency_ms": round(latency_ms, 2) if latency_ms is not None else None,
    })
    status = "PASS" if passed else "FAIL"
    print(f"[{status}] {suite} :: {name}" + (f" ({latency_ms:.1f}ms)" if latency_ms is not None else "") + (f" -> {detail}" if not passed or detail else ""))


def http_call(url, method="GET", json_body=None, headers=None, timeout=15):
    hdrs = dict(headers or {})
    data = None
    if json_body is not None:
        data = json.dumps(json_body).encode("utf-8")
        hdrs.setdefault("Content-Type", "application/json")
    hdrs.setdefault("Accept", "application/json")
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            elapsed = (time.perf_counter() - t0) * 1000.0
            return resp.status, dict(resp.headers), raw, elapsed
    except urllib.error.HTTPError as err:
        raw = err.read().decode("utf-8", errors="replace")
        elapsed = (time.perf_counter() - t0) * 1000.0
        return err.code, dict(err.headers), raw, elapsed


def multipart_upload(url, filename, content_bytes, password=None):
    boundary = "----QABoundary" + uuid.uuid4().hex
    parts = [
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="{filename}"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n".encode("utf-8"),
        content_bytes,
        b"\r\n",
    ]
    if password is not None:
        parts.append(
            f'--{boundary}\r\nContent-Disposition: form-data; name="password"\r\n\r\n{password}\r\n'.encode("utf-8")
        )
    parts.append(f"--{boundary}--\r\n".encode("utf-8"))
    body = b"".join(parts)
    req = urllib.request.Request(
        url,
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}", "Accept": "application/json"},
        method="POST",
    )
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            return resp.status, dict(resp.headers), resp.read().decode("utf-8", errors="replace"), (time.perf_counter() - t0) * 1000.0
    except urllib.error.HTTPError as err:
        return err.code, dict(err.headers), err.read().decode("utf-8", errors="replace"), (time.perf_counter() - t0) * 1000.0


def run_api_and_db_suite():
    # 1. Health & Nginx proxy
    st, hdrs, raw, ms = http_call(f"{FRONTEND_URL}/api/v1/health")
    health_ok = st == 200 and '"db":"UP"' in raw.replace(" ", "")
    record("API", "GET /api/v1/health via Nginx proxy", health_ok, f"status={st}, body={raw}", ms)

    # Verify Nginx security headers on SPA & API
    st_spa, spa_hdrs, _, ms_spa = http_call(f"{FRONTEND_URL}/")
    lower_spa = {k.lower(): v for k, v in spa_hdrs.items()}
    has_csp = "content-security-policy" in lower_spa and "x-content-type-options" in lower_spa and "x-frame-options" in lower_spa
    record("Security", "Nginx SPA security headers & CSP present", st_spa == 200 and has_csp, f"headers={list(lower_spa.keys())}", ms_spa)

    lower_api = {k.lower(): v for k, v in hdrs.items()}
    has_cache_nostore = "no-store" in lower_api.get("cache-control", "")
    record("Security", "API Cache-Control: no-store header", has_cache_nostore, f"cache-control={lower_api.get('cache-control')}", None)

    # 2. Dashboard overview & periods (MONTH, FY, QUARTER, CUSTOM, invalid custom range)
    for pt, val in [("MONTH", ""), ("FY", "FY 2026-27"), ("QUARTER", "Q1 FY2026-27"), ("DAY", "")]:
        qs = f"periodType={pt}" + (f"&value={urllib.parse.quote(val)}" if val else "")
        st, _, raw, ms = http_call(f"{FRONTEND_URL}/api/v1/dashboard/overview?{qs}")
        ok = st == 200 and '"safeToSpend"' in raw and '"summary"' in raw
        record("API", f"GET /dashboard/overview ({pt})", ok, f"status={st}", ms)

    st, _, raw, ms = http_call(f"{FRONTEND_URL}/api/v1/dashboard/overview?periodType=CUSTOM&fromDate=2026-10-10&toDate=2026-10-01")
    record("API", "Invalid CUSTOM date range rejected (400)", st == 400, f"status={st}", ms)

    # 3. Account balance update + Safe-to-Spend BALANCE_BACKED math
    st, _, acc_raw, ms = http_call(f"{FRONTEND_URL}/api/v1/settings/accounts")
    accounts = json.loads(acc_raw) if st == 200 else []
    bank_acc = next((a for a in accounts if a.get("accountType") in ("BANK", "SAVINGS", "CURRENT")), None)
    if bank_acc:
        st_b, _, upd_raw, ms_b = http_call(
            f"{FRONTEND_URL}/api/v1/accounts/{bank_acc['id']}/balance",
            method="PATCH",
            json_body={"currentBalance": 25000.00, "includeInSafeToSpend": True},
        )
        record("API", "PATCH /accounts/{id}/balance updates liquid balance", st_b == 200, f"status={st_b}", ms_b)
        _, _, sts_raw, _ = http_call(f"{FRONTEND_URL}/api/v1/dashboard/safe-to-spend?windowDays=15")
        sts = json.loads(sts_raw)
        record("DB_Math", "Safe-to-Spend reflects BALANCE_BACKED mode", sts.get("mode") == "BALANCE_BACKED" and sts.get("liquidCash") is not None, f"mode={sts.get('mode')}, cash={sts.get('liquidCash')}")
    else:
        record("DB_Math", "Liquid account available for balance check", False, "No bank account seeded")

    # 4. Transaction CRUD + Splits + Tags + Search + Validation boundaries
    # Create negative amount -> must fail 400
    st_neg, _, _, _ = http_call(
        f"{FRONTEND_URL}/api/v1/transactions",
        method="POST",
        json_body={"amount": -50, "type": "EXPENSE", "merchant": "NEG TEST"},
    )
    record("API", "Negative transaction amount rejected (400)", st_neg == 400, f"status={st_neg}")

    # Create valid transaction
    st_c, _, raw_c, ms_c = http_call(
        f"{FRONTEND_URL}/api/v1/transactions",
        method="POST",
        json_body={"amount": 1000.00, "type": "EXPENSE", "merchant": "QAAPI_STORE", "categoryId": "N01", "notes": "Live QA test"},
    )
    created_tx = json.loads(raw_c) if st_c == 200 else {}
    tx_id = created_tx.get("id")
    record("API", "POST /transactions creates CONFIRMED tx", st_c == 200 and bool(tx_id), f"id={tx_id}", ms_c)

    if tx_id:
        # Bad split sum (600 != 1000) -> 400
        st_bad_split, _, _, _ = http_call(
            f"{FRONTEND_URL}/api/v1/transactions/{tx_id}/splits",
            method="PUT",
            json_body=[{"categoryId": "N01", "amount": 600.00}],
        )
        record("DB_Math", "Split sum mismatch rejected (400)", st_bad_split == 400, f"status={st_bad_split}")

        # Negative split -> 400
        st_neg_split, _, _, _ = http_call(
            f"{FRONTEND_URL}/api/v1/transactions/{tx_id}/splits",
            method="PUT",
            json_body=[{"categoryId": "N01", "amount": 1200.00}, {"categoryId": "W02", "amount": -200.00}],
        )
        record("DB_Math", "Negative split item rejected (400)", st_neg_split == 400, f"status={st_neg_split}")

        # Valid split 700 + 300 = 1000
        st_sp, _, raw_sp, ms_sp = http_call(
            f"{FRONTEND_URL}/api/v1/transactions/{tx_id}/splits",
            method="PUT",
            json_body=[{"categoryId": "N01", "amount": 700.00}, {"categoryId": "W02", "amount": 300.00}],
        )
        sp_json = json.loads(raw_sp) if st_sp == 200 else {}
        record("API", "PUT /transactions/{id}/splits persists 2 splits", st_sp == 200 and sp_json.get("split") is True and len(sp_json.get("splits", [])) == 2, f"status={st_sp}", ms_sp)

        # Updating amount on split tx rejected cleanly
        st_amt_blk, _, _, _ = http_call(
            f"{FRONTEND_URL}/api/v1/transactions/{tx_id}",
            method="PATCH",
            json_body={"amount": 1200.00},
        )
        record("DB_Math", "Editing amount of split tx blocked until splits cleared", st_amt_blk == 400, f"status={st_amt_blk}")

        # Tags deduplication & Hibernate delete-before-insert re-update
        st_t1, _, _, _ = http_call(f"{FRONTEND_URL}/api/v1/transactions/{tx_id}/tags", method="PUT", json_body=["Reimbursable", "Work"])
        st_t2, _, raw_t2, _ = http_call(f"{FRONTEND_URL}/api/v1/transactions/{tx_id}/tags", method="PUT", json_body=["Work", "work", "Tax"])
        t2_tags = json.loads(raw_t2).get("tags", []) if st_t2 == 200 else []
        record("DB_Integrity", "Tag update & slug deduplication without flush collision", st_t1 == 200 and st_t2 == 200 and sorted(t2_tags) == ["tax", "work"], f"tags={t2_tags}")

        # Search returns camelCase DTO
        st_s, _, raw_s, ms_s = http_call(
            f"{FRONTEND_URL}/api/v1/transactions/search",
            method="POST",
            json_body={"merchant": "QAAPI_STORE"},
        )
        rows = json.loads(raw_s) if st_s == 200 else []
        camel_ok = bool(rows) and "txDate" in rows[0] and "tx_date" not in rows[0]
        record("API", "POST /transactions/search returns camelCase TransactionResponse", st_s == 200 and camel_ok, f"count={len(rows)}", ms_s)

        # SQLi test on search
        st_sqli, _, raw_sqli, _ = http_call(
            f"{FRONTEND_URL}/api/v1/transactions/search",
            method="POST",
            json_body={"merchant": "' OR '1'='1' --"},
        )
        record("Security", "SQL injection payload in merchant search safe (0 rows, 200)", st_sqli == 200 and json.loads(raw_sqli) == [], f"status={st_sqli}")

    # 5. CSV Upload + Idempotent Re-upload + Bad extension reject
    run_tok = uuid.uuid4().hex[:6].upper()
    unique_amt = f"{100 + (int(run_tok, 16) % 799)}.{(int(run_tok[:2], 16) % 89) + 10}"
    csv_body = f"Date,Narration,Chq./Ref.No.,Withdrawal Amt,Deposit Amt\n10-12-2026,UPI-QAMART{run_tok}-BLR,UTRQA{run_tok},{unique_amt},\n".encode("utf-8")
    st_u1, _, raw_u1, ms_u1 = multipart_upload(f"{FRONTEND_URL}/api/v1/import/upload", f"qa_stmt_{run_tok}.csv", csv_body)
    u1 = json.loads(raw_u1) if st_u1 == 200 else {}
    record("Ingestion", "CSV statement upload extracts transaction", st_u1 == 200 and u1.get("confirmed", 0) + u1.get("review", 0) == 1, f"res={u1}", ms_u1)

    st_u2, _, raw_u2, _ = multipart_upload(f"{FRONTEND_URL}/api/v1/import/upload", f"qa_stmt_{run_tok}.csv", csv_body)
    u2 = json.loads(raw_u2) if st_u2 == 200 else {}
    record("Ingestion", "CSV re-upload deduplicates cleanly without 500", st_u2 == 200 and u2.get("duplicates", 0) == 1, f"res={u2}")

    st_bad_ext, _, _, _ = multipart_upload(f"{FRONTEND_URL}/api/v1/import/upload", "malware.exe", b"MZ\x90\x00")
    record("Security", "Disallowed file upload extension (.exe) rejected (400)", st_bad_ext == 400, f"status={st_bad_ext}")

    # 6. Bills lifecycle
    st_bill, _, raw_bill, ms_bill = http_call(
        f"{FRONTEND_URL}/api/v1/bills",
        method="POST",
        json_body={"name": "QA Internet Bill", "merchantPattern": "ACT FIBER", "amount": 1199.00, "cadence": "MONTHLY", "nextDueDate": "2026-12-25"},
    )
    bill_id = json.loads(raw_bill).get("id") if st_bill == 200 else None
    record("API", "POST /bills creates tracked bill", st_bill == 200 and bool(bill_id), f"id={bill_id}", ms_bill)
    if bill_id:
        st_paid, _, raw_paid, _ = http_call(f"{FRONTEND_URL}/api/v1/bills/{bill_id}/mark-paid", method="POST", json_body={})
        paid_due = json.loads(raw_paid).get("nextDueDate") if st_paid == 200 else None
        record("API", "POST /bills/{id}/mark-paid advances due date", st_paid == 200 and paid_due == "2027-01-25", f"nextDueDate={paid_due}")

    # 7. Credit Cards CRUD + Invalid validation
    st_cc_bad, _, _, _ = http_call(
        f"{FRONTEND_URL}/api/v1/credit-cards",
        method="POST",
        json_body={"cardName": "Bad Card", "bankName": "HDFC", "holderName": "P01", "cardNetwork": "VISA", "last4": "12AB"},
    )
    record("API", "CreditCard validation rejects non-4-digit last4 (400)", st_cc_bad == 400, f"status={st_cc_bad}")

    # 8. Budgets + Copy previous month
    st_b1, _, _, _ = http_call(
        f"{FRONTEND_URL}/api/v1/budgets",
        method="POST",
        json_body={"categoryId": "N01", "yearMonth": "2026-11", "budgetAmount": 12000.00},
    )
    st_bcp, _, _, _ = http_call(f"{FRONTEND_URL}/api/v1/budgets/copy-previous?yearMonth=2026-12", method="POST", json_body={})
    record("API", "Budget create + copy-previous month", st_b1 == 200 and st_bcp == 200, f"create={st_b1}, copy={st_bcp}")

    # 9. Mailbox Demo Connect + Sync + Purge Disconnect
    st_mc, _, _, _ = http_call(f"{FRONTEND_URL}/api/v1/mailbox/connect", method="POST", json_body={"provider": "GMAIL", "email": "qa.demo@example.com"})
    st_ms, _, raw_ms, _ = http_call(f"{FRONTEND_URL}/api/v1/mailbox/sync", method="POST", json_body={"provider": "GMAIL"})
    st_md, _, _, _ = http_call(f"{FRONTEND_URL}/api/v1/mailbox/disconnect", method="POST", json_body={"provider": "GMAIL", "purgeData": True})
    record("Ingestion", "Mailbox demo connect -> sync -> disconnect+purge", st_mc == 200 and st_ms == 200 and st_md == 200, f"sync={raw_ms[:120]}")

    # 10. Hybrid RAG Assistant endpoints (/assistant/ask and /api/v1/chat/widget)
    st_rag, _, raw_rag, ms_rag = http_call(
        f"{FRONTEND_URL}/assistant/ask",
        method="POST",
        json_body={"question": "How much did I spend this month?"},
    )
    rag_json = json.loads(raw_rag) if st_rag == 200 else {}
    record("RAG", "POST /assistant/ask Type A structured spending query", st_rag == 200 and rag_json.get("routeType") == "TYPE_A" and bool(rag_json.get("metrics")), f"route={rag_json.get('routeType')}", ms_rag)

    st_w, _, raw_w, ms_w = http_call(
        f"{FRONTEND_URL}/api/v1/chat/widget",
        method="POST",
        json_body={"message": "How much money can I safely spend before the month ends?"},
    )
    w_json = json.loads(raw_w) if st_w == 200 else {}
    record("RAG", "POST /api/v1/chat/widget Safe-to-Spend query", st_w == 200 and w_json.get("success") is True and bool(w_json.get("conversationId")), f"route={w_json.get('routeType')}", ms_w)

    # 11. Settings export / import round-trip check
    st_exp, _, raw_exp, ms_exp = http_call(f"{FRONTEND_URL}/api/v1/settings/export")
    exp_json = json.loads(raw_exp) if st_exp == 200 else {}
    no_secret_leak = "mailbox_connections" not in exp_json and "enc:v1:" not in raw_exp
    record("DB_Integrity", "GET /settings/export excludes OAuth tokens", st_exp == 200 and no_secret_leak, f"keys={list(exp_json.keys())}", ms_exp)

    # Cleanup temp transaction if created & keep bill/budget or leave crisp state (we can delete QA tx at end after checking UI or keep unique marker)
    if tx_id:
        http_call(f"{FRONTEND_URL}/api/v1/transactions/{tx_id}/splits", method="PUT", json_body=[])
        st_del, _, _, _ = http_call(f"{FRONTEND_URL}/api/v1/transactions/{tx_id}", method="DELETE")
        record("API", "DELETE /transactions/{id} returns 204", st_del == 204, f"status={st_del}")
    if bill_id:
        http_call(f"{FRONTEND_URL}/api/v1/bills/{bill_id}", method="DELETE")

    # 12. Performance & Concurrency Benchmark (20 concurrent overview + search requests)
    latencies = []
    errors = 0
    def worker(idx):
        url = f"{FRONTEND_URL}/api/v1/dashboard/overview?periodType=MONTH" if idx % 2 == 0 else f"{FRONTEND_URL}/api/v1/transactions?limit=100"
        st_c, _, _, ms_c = http_call(url)
        return st_c == 200, ms_c

    t_start = time.perf_counter()
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        for ok, ms_c in ex.map(worker, range(30)):
            latencies.append(ms_c)
            if not ok:
                errors += 1
    total_wall = (time.perf_counter() - t_start) * 1000.0
    lat_sorted = sorted(latencies)
    p50 = statistics.median(lat_sorted)
    p95 = lat_sorted[int(0.95 * len(lat_sorted)) - 1]
    p99 = lat_sorted[-1]
    record(
        "Performance",
        "30 concurrent read requests (10 threads)",
        errors == 0 and p95 < 1000,
        f"errors={errors}, p50={p50:.1f}ms, p95={p95:.1f}ms, max={p99:.1f}ms, wall={total_wall:.1f}ms",
        p95,
    )


if __name__ == "__main__":
    run_api_and_db_suite()
    os.makedirs("tests/api", exist_ok=True)
    with open("tests/api/live-qa-results.json", "w") as f:
        json.dump(RESULTS, f, indent=2)
    failed = [r for r in RESULTS if not r["passed"]]
    print(f"\nSUMMARY: {len(RESULTS) - len(failed)}/{len(RESULTS)} passed, {len(failed)} failed.")
    sys.exit(1 if failed else 0)
