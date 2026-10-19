#!/usr/bin/env python3
"""
Android SMS Sync Script for Finance Tracker AI
Extracts SMS messages directly from a connected Android device via ADB
and pushes them to the Finance Tracker AI backend API (/api/v1/import/android).

Usage:
  python3 scripts/android_sms_sync.py [backend_url]
  Example: python3 scripts/android_sms_sync.py http://localhost:8080
"""

import sys
import subprocess
import json
import urllib.request
import urllib.error

def check_adb():
    try:
        result = subprocess.run(["adb", "devices"], capture_output=True, text=True, check=True)
        lines = result.stdout.strip().split('\n')[1:]
        devices = [line.split('\t')[0] for line in lines if '\tdevice' in line]
        return devices
    except (subprocess.SubprocessError, FileNotFoundError):
        return []

def query_android_sms():
    print("Querying SMS messages from Android device via ADB...")
    # Query content://sms/inbox
    cmd = ["adb", "shell", "content", "query", "--uri", "content://sms/inbox", "--projection", "address:body:date"]
    try:
        result = subprocess.run(cmd, capture_output=True, text=True, check=True)
        messages = []
        for line in result.stdout.strip().split('\n'):
            if not line.startswith("Row:"):
                continue
            # Row: 0 _id=1, address=HDFCBK, body=Rs 1500 debited, date=1697625600000
            parts = line.split(',')
            msg_data = {}
            for part in parts:
                if '=' in part:
                    k, v = part.strip().split('=', 1)
                    msg_data[k.strip()] = v.strip()

            body = msg_data.get('body', '')
            sender = msg_data.get('address', 'UNKNOWN')
            date = msg_data.get('date', '')

            if body:
                messages.append({
                    "sender": sender,
                    "body": body,
                    "timestamp": date
                })
        return messages
    except Exception as e:
        print(f"Error querying SMS via ADB: {e}")
        return []

def main():
    base_url = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8080"
    base_url = base_url.rstrip('/')

    devices = check_adb()
    if not devices:
        print("Error: No Android device connected via ADB or adb not installed.")
        print("Make sure USB debugging is enabled on your Android phone.")
        sys.exit(1)

    print(f"Connected Android device(s): {devices}")
    messages = query_android_sms()
    print(f"Extracted {len(messages)} total messages from device.")

    if not messages:
        print("No messages found to sync.")
        return

    # Filter for financial keywords to send a clean batch
    keywords = ['debited', 'credited', 'spent', 'rs.', 'rs ', 'inr', 'upi', 'a/c', 'acct', 'paid', 'txn', 'transfer', 'imps', 'neft', 'rtgs']
    financial_messages = []
    for m in messages:
        lower_body = m['body'].lower()
        if any(kw in lower_body for kw in keywords) or '₹' in lower_body:
            financial_messages.append(m)

    print(f"Filtered down to {len(financial_messages)} potential financial messages.")

    payload = {
        "deviceId": devices[0],
        "source": "ANDROID_ADB_SYNC",
        "messages": financial_messages
    }

    url = f"{base_url}/api/v1/import/android"
    print(f"Syncing with Finance Tracker AI backend at {url}...")

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode('utf-8'),
        headers={'Content-Type': 'application/json'},
        method='POST'
    )

    try:
        with urllib.request.urlopen(req) as response:
            res_data = json.loads(response.read().decode('utf-8'))
            print("Successfully synced with backend!")
            print(json.dumps(res_data, indent=2))
    except urllib.error.HTTPError as e:
        print(f"HTTP Error: {e.code} - {e.reason}")
        print(e.read().decode('utf-8'))
    except Exception as e:
        print(f"Connection error: {e}")

if __name__ == '__main__':
    main()
