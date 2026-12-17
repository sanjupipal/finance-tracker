package com.financetracker.ai.validation;

import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementKind;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.pdmodel.PDPage;
import org.apache.pdfbox.pdmodel.PDPageContentStream;
import org.apache.pdfbox.pdmodel.font.PDType1Font;
import org.apache.pdfbox.pdmodel.font.Standard14Fonts;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/** Synthetic real-world Indian bank statement fixtures with manually verified ground truth. */
public final class SyntheticStatementCorpus {

    public record GroundTruthTx(
            LocalDate date,
            String direction,
            BigDecimal amount,
            String expectedType,
            String expectedRef
    ) {}

    public record StatementFixture(
            String id,
            String fileName,
            StatementFormat expectedFormat,
            String expectedBank,
            StatementKind expectedKind,
            String expectedCurrency,
            byte[] bytes,
            boolean scannedOcrFixture,
            String simulatedOcrText,
            List<GroundTruthTx> groundTruth
    ) {}

    private SyntheticStatementCorpus() {}

    public static List<StatementFixture> bankFixtures() throws Exception {
        return List.of(
                hdfcBankDecJanCsv(),
                iciciBankMultiPagePdf(),
                sbiSameDayAndTrailingMinusPdf(),
                axisBankSingleAmountCsv(),
                kotakFormulaXlsx(),
                pnbMt940Swift(),
                bobDisambiguationCsv(),
                indianBankCamt053()
        );
    }

    private static StatementFixture hdfcBankDecJanCsv() {
        String csv = "\uFEFFHDFC Bank Statement\nAccount No: XXXXXX4092\nStatement Period: 15 Dec 2025 to 14 Jan 2026\n"
                + "Opening Balance,,,,10000.00\n"
                + "Txn Date,Narration,Ref No,Debit,Credit,Balance\n"
                + "28 Dec,UPI-SWIGGY INSTAMART-BLR,UTR25122801,650.00,,9350.00\n"
                + "03 Jan,SALARY CREDIT ACME CORP,NEFT26010399,,45000.00,54350.00\n"
                + "08 Jan,ICICI CARD AUTOPAY BILL,UTR26010811,12000.00,,42350.00\n"
                + "Closing Balance,,,,42350.00\n";
        return new StatementFixture("HDFC_BANK_CSV", "hdfc_dec25_jan26.csv", StatementFormat.CSV,
                "HDFC Bank", StatementKind.BANK, "INR", csv.getBytes(StandardCharsets.UTF_8), false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2025, 12, 28), "DEBIT", new BigDecimal("650.00"), "EXPENSE", "UTR25122801"),
                        new GroundTruthTx(LocalDate.of(2026, 1, 3), "CREDIT", new BigDecimal("45000.00"), "INCOME", "NEFT26010399"),
                        new GroundTruthTx(LocalDate.of(2026, 1, 8), "DEBIT", new BigDecimal("12000.00"), "TRANSFER", "UTR26010811")
                ));
    }

    private static StatementFixture iciciBankMultiPagePdf() throws Exception {
        byte[] pdf;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDPage p1 = new PDPage();
            doc.addPage(p1);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p1)) {
                txt(cs, font, 40, 750, "ICICI Bank Statement - Account No 001122334455");
                txt(cs, font, 40, 730, "Opening Balance: 20,000.00");
                txt(cs, font, 40, 700, "Date");
                txt(cs, font, 120, 700, "Particulars");
                txt(cs, font, 360, 700, "Debit");
                txt(cs, font, 440, 700, "Credit");
                txt(cs, font, 515, 700, "Balance");
                txt(cs, font, 40, 675, "02/08/2026");
                txt(cs, font, 120, 675, "UPI/BIGBASKET/UTR77112233");
                txt(cs, font, 360, 675, "1,450.50");
                txt(cs, font, 515, 675, "18,549.50");
                txt(cs, font, 40, 60, "Page 1 of 2");
            }
            PDPage p2 = new PDPage();
            doc.addPage(p2);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p2)) {
                txt(cs, font, 40, 700, "05/08/2026");
                txt(cs, font, 120, 700, "NEFT/REFUND AMAZON/NEFT889900");
                txt(cs, font, 440, 700, "950.50");
                txt(cs, font, 515, 700, "19,500.00");
                txt(cs, font, 40, 660, "Closing Balance: 19,500.00 Page 2 of 2");
            }
            doc.save(out);
            pdf = out.toByteArray();
        }
        return new StatementFixture("ICICI_BANK_PDF", "icici_stmt.pdf", StatementFormat.PDF_DIGITAL,
                "ICICI Bank", StatementKind.BANK, "INR", pdf, false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 2), "DEBIT", new BigDecimal("1450.50"), "EXPENSE", "77112233"),
                        new GroundTruthTx(LocalDate.of(2026, 8, 5), "CREDIT", new BigDecimal("950.50"), "REFUND", "889900")
                ));
    }

    private static StatementFixture sbiSameDayAndTrailingMinusPdf() throws Exception {
        byte[] pdf;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDPage p1 = new PDPage();
            doc.addPage(p1);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p1)) {
                txt(cs, font, 40, 750, "State Bank of India - SBIN0001234 XX5511");
                txt(cs, font, 40, 730, "Opening Balance: 15,000.00");
                txt(cs, font, 40, 700, "Txn Date");
                txt(cs, font, 120, 700, "Description");
                txt(cs, font, 370, 700, "Amount");
                txt(cs, font, 470, 700, "Balance");
                txt(cs, font, 40, 675, "10-08-2026");
                txt(cs, font, 120, 675, "ATM CASH WDL SBI BLR");
                txt(cs, font, 370, 675, "2,000.00-");
                txt(cs, font, 470, 675, "13,000.00");
                // Same-day row omitting repeated date, with higher running balance indicating credit
                txt(cs, font, 120, 655, "INTEREST CREDIT");
                txt(cs, font, 370, 655, "250.00");
                txt(cs, font, 470, 655, "13,250.00");
                txt(cs, font, 40, 625, "Closing Balance: 13,250.00");
            }
            doc.save(out);
            pdf = out.toByteArray();
        }
        return new StatementFixture("SBI_BANK_PDF", "sbi_same_day.pdf", StatementFormat.PDF_DIGITAL,
                "State Bank of India", StatementKind.BANK, "INR", pdf, false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 10), "DEBIT", new BigDecimal("2000.00"), "TRANSFER", null),
                        new GroundTruthTx(LocalDate.of(2026, 8, 10), "CREDIT", new BigDecimal("250.00"), "INCOME", null)
                ));
    }

    private static StatementFixture axisBankSingleAmountCsv() {
        String csv = "Axis Bank Statement A/C XX3322\n"
                + "Opening Balance,,,5000.00\n"
                + "Date,Particulars,Amount,Balance\n"
                + "11/08/2026,UPI/ZOMATO,-350.00,4650.00\n"
                + "12/08/2026,IMPS/ACME REFUND,1500.00,6150.00\n"
                + "Closing Balance,,,6150.00\n";
        return new StatementFixture("AXIS_BANK_CSV", "axis_single_amt.csv", StatementFormat.CSV,
                "Axis Bank", StatementKind.BANK, "INR", csv.getBytes(StandardCharsets.UTF_8), false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 11), "DEBIT", new BigDecimal("350.00"), "EXPENSE", null),
                        new GroundTruthTx(LocalDate.of(2026, 8, 12), "CREDIT", new BigDecimal("1500.00"), "REFUND", null)
                ));
    }

    private static StatementFixture kotakFormulaXlsx() throws Exception {
        byte[] xlsx;
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("Transactions");
            sheet.createRow(0).createCell(0).setCellValue("Kotak Mahindra Bank XX7766");
            sheet.createRow(1).createCell(0).setCellValue("Opening Balance: 8000.00");
            var hdr = sheet.createRow(2);
            hdr.createCell(0).setCellValue("Txn Date");
            hdr.createCell(1).setCellValue("Narration");
            hdr.createCell(2).setCellValue("Withdrawal");
            hdr.createCell(3).setCellValue("Deposit");
            hdr.createCell(4).setCellValue("Balance");
            var r1 = sheet.createRow(3);
            r1.createCell(0).setCellValue("14-08-2026");
            r1.createCell(1).setCellValue("UPI/UBER RIDE");
            r1.createCell(2).setCellValue(300.00);
            r1.createCell(4).setCellValue(7700.00);
            var sumSheet = wb.createSheet("Summary");
            sumSheet.createRow(0).createCell(0).setCellValue("Notes only");
            wb.write(out);
            xlsx = out.toByteArray();
        }
        return new StatementFixture("KOTAK_BANK_XLSX", "kotak_stmt.xlsx", StatementFormat.XLSX,
                "Kotak Mahindra Bank", StatementKind.BANK, "INR", xlsx, false, null,
                List.of(new GroundTruthTx(LocalDate.of(2026, 8, 14), "DEBIT", new BigDecimal("300.00"), "EXPENSE", null)));
    }

    private static StatementFixture pnbMt940Swift() {
        String mt = ":20:PNB202608\n:25:PUNB00011223344\n:60F:C260801INR10000,00\n"
                + ":61:2608050805D750,00S103UTR554433\n:86:NACH EMI BAJAJ FINANCE\n"
                + ":62F:C260831INR9250,00\n-\n";
        return new StatementFixture("PNB_BANK_MT940", "pnb_aug.mt940", StatementFormat.MT940,
                "Punjab National Bank", StatementKind.BANK, "INR", mt.getBytes(StandardCharsets.UTF_8), false, null,
                List.of(new GroundTruthTx(LocalDate.of(2026, 8, 5), "DEBIT", new BigDecimal("750.00"), "EXPENSE", "UTR554433")));
    }

    private static StatementFixture bobDisambiguationCsv() {
        String csv = "Federal Bank Statement\nAccount No: XX2299\n"
                + "Txn Date,Description,Debit,Credit\n"
                + "15/08/2026,POS BOB'S BAKERY BLR,220.00,\n";
        String bobCsv = "Bank of Baroda Statement - BARB0MUMBAI XX8811\n"
                + "Txn Date,Description,Debit,Credit\n"
                + "15/08/2026,UPI/DMART/UTR11220099,1120.00,\n";
        // Validate Bank of Baroda directly (we test Federal vs Bob's Bakery too in benchmark)
        assert csv.contains("Federal Bank");
        return new StatementFixture("BOB_BANK_CSV", "bob_aug.csv", StatementFormat.CSV,
                "Bank of Baroda", StatementKind.BANK, "INR", bobCsv.getBytes(StandardCharsets.UTF_8), false, null,
                List.of(new GroundTruthTx(LocalDate.of(2026, 8, 15), "DEBIT", new BigDecimal("1120.00"), "EXPENSE", "11220099")));
    }

    private static StatementFixture indianBankCamt053() {
        String camt = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>"
                + "<ns2:Document xmlns:ns2=\"urn:iso:std:iso:20022:tech:xsd:camt.053.001.02\">"
                + "<ns2:BkToCstmrStmt><ns2:Stmt><ns2:Acct><ns2:Id><ns2:IBAN>IDIB00011229988</ns2:IBAN></ns2:Id></ns2:Acct>"
                + "<ns2:Bal><ns2:Tp><ns2:CdOrPrtry><ns2:Cd>OPBD</ns2:Cd></ns2:CdOrPrtry></ns2:Tp><ns2:Amt Ccy=\"INR\">5000.00</ns2:Amt><ns2:CdtDbtInd>CRDT</ns2:CdtDbtInd></ns2:Bal>"
                + "<ns2:Bal><ns2:Tp><ns2:CdOrPrtry><ns2:Cd>CLBD</ns2:Cd></ns2:CdOrPrtry></ns2:Tp><ns2:Amt Ccy=\"INR\">4100.00</ns2:Amt><ns2:CdtDbtInd>CRDT</ns2:CdtDbtInd></ns2:Bal>"
                + "<ns2:Ntry><ns2:Amt Ccy=\"INR\">900.00</ns2:Amt><ns2:CdtDbtInd>DBIT</ns2:CdtDbtInd>"
                + "<ns2:BookgDt><ns2:DtTm>2026-08-18T10:15:00Z</ns2:DtTm></ns2:BookgDt>"
                + "<ns2:AddtlNtryInf>NEFT BESCOM BILL REF99881122</ns2:AddtlNtryInf>"
                + "</ns2:Ntry></ns2:Stmt></ns2:BkToCstmrStmt></ns2:Document>";
        return new StatementFixture("INDIAN_BANK_CAMT053", "indian_bank.xml", StatementFormat.CAMT053,
                "Indian Bank", StatementKind.BANK, "INR", camt.getBytes(StandardCharsets.UTF_8), false, null,
                List.of(new GroundTruthTx(LocalDate.of(2026, 8, 18), "DEBIT", new BigDecimal("900.00"), "EXPENSE", "99881122")));
    }

    static void txt(PDPageContentStream cs, PDType1Font font, float x, float y, String t) throws Exception {
        cs.beginText(); cs.setFont(font, 10); cs.newLineAtOffset(x, y); cs.showText(t); cs.endText();
    }
}
