# Guide: Extracting Historical iPhone SMS for Finance Tracker AI

Because Apple's iOS sandbox prevents third-party apps from reading your live message history directly, you can extract historical bank SMS messages from an iTunes/Finder iPhone backup using a USB cable and our automated Python script.

---

## Prerequisites on Ubuntu
Install `libimobiledevice` and SQLite utilities:
```bash
sudo apt update
sudo apt install libimobiledevice6 libimobiledevice-utils python3-sqlite3
```

---

## Step 1: Connect iPhone & Create Backup
1. Plug your iPhone into your Ubuntu laptop via USB.
2. Unlock your phone and tap **Trust This Computer** (enter your passcode).
3. Create an unencrypted local backup on your Ubuntu machine:
   ```bash
   idevicebackup2 backup ~/iphone_backup
   ```
   *(Keep your screen unlocked during backup).*

---

## Step 2: Locate & Copy `sms.db`
The iPhone SMS database (`sms.db`) is stored inside the backup under a hashed directory name.

Find and copy it to your Finance Tracker directory:
```bash
find ~/iphone_backup -name "*3d0d7e5fb6228d43effc3be94297276292679da3*" -exec cp {} ./sms.db \;
```

---

## Step 3: Run the Extraction Script
We created an automated extraction script at `scripts/extract_sms.py` that filters for bank transactions, UPI transfers, debits, credits, and amounts while ignoring personal chats and OTPs.

Run the script:
```python
python3 scripts/extract_sms.py sms.db
```

This generates **`extracted_bank_messages.txt`**.

---

## Step 4: Import into Finance Tracker AI
1. Open Finance Tracker AI (`http://localhost:3000` or via your Tailscale IP).
2. Go to **Import Messages** (`/import`).
3. Under **Upload file**, select `extracted_bank_messages.txt`.
4. Click **Import file**.
5. Review extracted transactions on the **Review** page (`/review`)!
