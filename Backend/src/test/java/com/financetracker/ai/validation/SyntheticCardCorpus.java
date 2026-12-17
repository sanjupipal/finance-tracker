package com.financetracker.ai.validation;

import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.validation.SyntheticStatementCorpus.GroundTruthTx;
import com.financetracker.ai.validation.SyntheticStatementCorpus.StatementFixture;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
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
import org.apache.pdfbox.pdmodel.graphics.image.LosslessFactory;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;

/** Synthetic real-world credit card statement fixtures across Indian issuers and OCR/OFX layouts. */
public final class SyntheticCardCorpus {

    private SyntheticCardCorpus() {}

    public static List<StatementFixture> cardFixtures() throws Exception {
        return List.of(
                hdfcCardDigitalPdf(),
                iciciCardXls(),
                sbiCardScannedOcrPdf(),
                axisCardOfxTimezone()
        );
    }

    private static StatementFixture hdfcCardDigitalPdf() throws Exception {
        byte[] pdf;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDType1Font font = new PDType1Font(Standard14Fonts.FontName.HELVETICA);
            PDPage p = new PDPage();
            doc.addPage(p);
            try (PDPageContentStream cs = new PDPageContentStream(doc, p)) {
                SyntheticStatementCorpus.txt(cs, font, 40, 750, "HDFC Bank Credit Card Statement Card No: 4321XXXXXXXX7712");
                SyntheticStatementCorpus.txt(cs, font, 40, 735, "Previous Balance: 10000.00   Total Amount Due: 5390.00   Minimum Amount Due: 500.00");
                SyntheticStatementCorpus.txt(cs, font, 40, 705, "Date");
                SyntheticStatementCorpus.txt(cs, font, 120, 705, "Description");
                SyntheticStatementCorpus.txt(cs, font, 410, 705, "Amount");
                SyntheticStatementCorpus.txt(cs, font, 500, 705, "Dr/Cr");

                SyntheticStatementCorpus.txt(cs, font, 40, 680, "02/08/2026");
                SyntheticStatementCorpus.txt(cs, font, 120, 680, "NEFT AUTOPAY THANK YOU PAYMENT");
                SyntheticStatementCorpus.txt(cs, font, 410, 680, "10,000.00");
                SyntheticStatementCorpus.txt(cs, font, 500, 680, "CR");

                SyntheticStatementCorpus.txt(cs, font, 40, 660, "05/08/2026");
                SyntheticStatementCorpus.txt(cs, font, 120, 660, "AMAZON EMI PRINCIPAL 4/12");
                SyntheticStatementCorpus.txt(cs, font, 410, 660, "4,500.00");
                SyntheticStatementCorpus.txt(cs, font, 500, 660, "DR");

                SyntheticStatementCorpus.txt(cs, font, 40, 640, "08/08/2026");
                SyntheticStatementCorpus.txt(cs, font, 120, 640, "FINANCE CHARGE & IGST ADD-ON CARD XXXX9901");
                SyntheticStatementCorpus.txt(cs, font, 410, 640, "890.00");
                SyntheticStatementCorpus.txt(cs, font, 500, 640, "DR");
            }
            doc.save(out);
            pdf = out.toByteArray();
        }
        return new StatementFixture("HDFC_CC_PDF", "hdfc_cc_stmt.pdf", StatementFormat.PDF_DIGITAL,
                "HDFC Bank", StatementKind.CREDIT_CARD, "INR", pdf, false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 2), "CREDIT", new BigDecimal("10000.00"), "TRANSFER", null),
                        new GroundTruthTx(LocalDate.of(2026, 8, 5), "DEBIT", new BigDecimal("4500.00"), "EXPENSE", null),
                        new GroundTruthTx(LocalDate.of(2026, 8, 8), "DEBIT", new BigDecimal("890.00"), "EXPENSE", null)
                ));
    }

    private static StatementFixture iciciCardXls() throws Exception {
        byte[] xls;
        try (HSSFWorkbook wb = new HSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var s = wb.createSheet("CardTxns");
            s.createRow(0).createCell(0).setCellValue("ICICI Bank Credit Card Statement XX4433");
            s.createRow(1).createCell(0).setCellValue("Previous Balance: 0.00");
            s.createRow(2).createCell(0).setCellValue("Total Amount Due: 2150.00");
            var h = s.createRow(3);
            h.createCell(0).setCellValue("Date");
            h.createCell(1).setCellValue("Particulars");
            h.createCell(2).setCellValue("Amount");
            h.createCell(3).setCellValue("Type");

            var r1 = s.createRow(4);
            r1.createCell(0).setCellValue("04/08/2026");
            r1.createCell(1).setCellValue("HPCL PETROL PUMP");
            r1.createCell(2).setCellValue(2200.00);
            r1.createCell(3).setCellValue("D");

            var r2 = s.createRow(5);
            r2.createCell(0).setCellValue("05/08/2026");
            r2.createCell(1).setCellValue("FUEL SURCHARGE WAIVER");
            r2.createCell(2).setCellValue(50.00);
            r2.createCell(3).setCellValue("C");
            wb.write(out);
            xls = out.toByteArray();
        }
        return new StatementFixture("ICICI_CC_XLS", "icici_cc.xls", StatementFormat.XLS,
                "ICICI Bank", StatementKind.CREDIT_CARD, "INR", xls, false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 4), "DEBIT", new BigDecimal("2200.00"), "EXPENSE", null),
                        new GroundTruthTx(LocalDate.of(2026, 8, 5), "CREDIT", new BigDecimal("50.00"), "REFUND", null)
                ));
    }

    private static StatementFixture sbiCardScannedOcrPdf() throws Exception {
        byte[] pdf;
        try (PDDocument doc = new PDDocument(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            PDPage page = new PDPage();
            doc.addPage(page);
            BufferedImage img = new BufferedImage(120, 60, BufferedImage.TYPE_INT_RGB);
            Graphics2D g = img.createGraphics();
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, 120, 60);
            g.dispose();
            var pdImg = LosslessFactory.createFromImage(doc, img);
            try (PDPageContentStream cs = new PDPageContentStream(doc, page)) {
                cs.drawImage(pdImg, 20, 650);
            }
            doc.save(out);
            pdf = out.toByteArray();
        }
        String ocrText = "SBI Credit Card Statement XX8801\n"
                + "Previous Balance: 0.00 Total Amount Due: 1150.00\n"
                + "l2/O8/2O26 FLIPKART PURCHASE l,25O.OO dr\n"
                + "l4/O8/2O26 CASHBACK CREDIT 100.00 cr\n";
        return new StatementFixture("SBI_CC_OCR", "sbi_cc_scan.pdf", StatementFormat.PDF_SCANNED,
                "State Bank of India", StatementKind.CREDIT_CARD, "INR", pdf, true, ocrText,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 12), "DEBIT", new BigDecimal("1250.00"), "EXPENSE", null),
                        new GroundTruthTx(LocalDate.of(2026, 8, 14), "CREDIT", new BigDecimal("100.00"), "INCOME", null)
                ));
    }

    private static StatementFixture axisCardOfxTimezone() {
        String ofx = "OFXHEADER:100\n<OFX><CREDITCARDMSGSRSV1><CCSTMTRS><CURDEF>INR"
                + "<CCACCTFROM><ACCTID>XXXX6655</ACCTID></CCACCTFROM>"
                + "<BANKTRANLIST><DTSTART>20260801000000.000[+5:30:IST]</DTSTART><DTEND>20260831235959.000[+5:30:IST]</DTEND>"
                + "<STMTTRN><TRNTYPE>DEBIT</TRNTYPE><DTPOSTED>20260810120000.000[-5:EST]</DTPOSTED>"
                + "<TRNAMT>-1999.00</TRNAMT><FITID>AXCC1001</FITID><NAME>SWIGGY DINEOUT</NAME></STMTTRN>"
                + "<STMTTRN><TRNTYPE>CREDIT</TRNTYPE><DTPOSTED>20260815120000.000[0:GMT]</DTPOSTED>"
                + "<TRNAMT>1999.00</TRNAMT><FITID>AXCC1002</FITID><NAME>BBPS BILL PAYMENT</NAME></STMTTRN>"
                + "</BANKTRANLIST><LEDGERBAL><BALAMT>-0.00</BALAMT></LEDGERBAL></CCSTMTRS></CREDITCARDMSGSRSV1></OFX>";
        return new StatementFixture("AXIS_CC_OFX", "axis_cc.ofx", StatementFormat.OFX,
                "Axis Bank", StatementKind.CREDIT_CARD, "INR", ofx.getBytes(StandardCharsets.UTF_8), false, null,
                List.of(
                        new GroundTruthTx(LocalDate.of(2026, 8, 10), "DEBIT", new BigDecimal("1999.00"), "EXPENSE", "AXCC1001"),
                        new GroundTruthTx(LocalDate.of(2026, 8, 15), "CREDIT", new BigDecimal("1999.00"), "TRANSFER", "AXCC1002")
                ));
    }
}
