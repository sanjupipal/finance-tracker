#!/usr/bin/env python3
"""
iPhone SMS Extractor for Finance Tracker AI
Extracts financial/bank SMS messages from an iPhone backup's sms.db database
and outputs a clean text file ready for import into Finance Tracker AI.

Usage:
  python3 scripts/extract_sms.py [path_to_sms.db]
"""

import sys
import os
import sqlite3
import re

def main():
    db_path = sys.argv[1] if len(sys.argv) > 1 else 'sms.db'

    if not os.path.exists(db_path):
        print(f"Error: Database file '{db_path}' not found.")
        print("Please place sms.db in this directory or provide the path as an argument.")
        print("Example: python3 scripts/extract_sms.py /path/to/sms.db")
        sys.exit(1)

    print(f"Connecting to iPhone SMS database: {db_path}...")
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
    except Exception as e:
        print(f"Error connecting to database: {e}")
        sys.exit(1)

    # Check if message table exists
    cursor.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='message';")
    if not cursor.fetchone():
        print("Error: 'message' table not found in database. Make sure this is a valid iOS sms.db file.")
        conn.close()
        sys.exit(1)

    print("Extracting messages...")
    cursor.execute("SELECT text, date FROM message WHERE text IS NOT NULL ORDER BY date ASC")
    rows = cursor.fetchall()
    print(f"Found {len(rows)} total messages in database.")

    # Financial keywords and regex patterns
    keywords = [
        'debited', 'credited', 'spent', 'rs.', 'rs ', 'inr', 'upi', 'a/c', 'acct',
        'paid', 'txn', 'transfer', 'imps', 'neft', 'rtgs', 'balance', 'avl bal',
        'withdrawn', 'deposit', 'pos', 'atm', 'vpa', 'hdfc', 'icici', 'sbi', 'axis'
    ]

    financial_messages = []
    seen = set()

    for text, date in rows:
        if not text:
            continue
        lower_text = text.lower()

        # Check if message contains financial keywords
        is_financial = any(kw in lower_text for kw in keywords)

        # Also check for currency amounts (e.g., Rs, INR, ₹ followed by digits)
        has_amount = bool(re.search(r'(rs\.?|inr|₹)\s*[\d,]+\.?\d*', lower_text))

        if is_financial or has_amount:
            cleaned_text = text.replace('\r\n', ' ').replace('\n', ' ').strip()
            if cleaned_text and cleaned_text not in seen:
                seen.add(cleaned_text)
                financial_messages.append(cleaned_text)

    output_file = 'extracted_bank_messages.txt'
    with open(output_file, 'w', encoding='utf-8') as f:
        for msg in financial_messages:
            f.write(msg + '\n')

    print(f"Success! Extracted {len(financial_messages)} financial messages to '{output_file}'.")
    print("You can now upload this file in Finance Tracker AI -> Import Messages.")

    conn.close()

if __name__ == '__main__':
    main()
