package com.financetracker.ai.ingestion;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementKind;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.parser.Camt053StatementParser;
import com.financetracker.ai.ingestion.parser.CsvParserAdapter;
import com.financetracker.ai.ingestion.parser.ExcelStatementParser;
import com.financetracker.ai.ingestion.parser.Mt940StatementParser;
import com.financetracker.ai.ingestion.parser.OfxQfxStatementParser;
import com.financetracker.ai.ingestion.parser.ParserContext;
import com.financetracker.ai.ingestion.parser.TabularStatementMapper;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;

class StructuredParsersTest {

    private final FileValidationService validator = new FileValidationService(15_728_640L);
    private final BankProfileRegistry profiles = new BankProfileRegistry();
    private final TransactionSemanticsClassifier classifier = new TransactionSemanticsClassifier();
    private final TabularStatementMapper mapper = new TabularStatementMapper(profiles, classifier);

    @Test
    void fileValidationDetectsSpoofedExtensionsAndSanitizesTraversalPaths() {
        byte[] pdfBytes = "%PDF-1.7\n...".getBytes(StandardCharsets.UTF_8);
        var valid = validator.validate("../../etc/hdfc_spoof.csv", pdfBytes);
        assertThat(valid.safeFileName()).isEqualTo("hdfc_spoof.csv");
        assertThat(valid.format()).isEqualTo(StatementFormat.PDF_DIGITAL);
    }

    @Test
    void csvHandlesBomSemicolonPreambleAndDescriptionContainingCr() {
        String csv = "\uFEFFHDFC BANK STATEMENT\nAccount Number: XXXXXX4092\nOpening Balance;;;;10000.00\n"
                + "Txn Date;Description;Debit Amt;Credit Amt;Closing Balance\n"
                + "01/08/2026;UPI-SWIGGY ORDER;450.00;;9550.00\n"
                + "02/08/2026;INTEREST CREDIT;;50.00;9600.00\n"
                + "Closing Balance;;;;9600.00\n";
        byte[] bytes = csv.getBytes(StandardCharsets.UTF_8);
        ParsedStatementDocument doc = new CsvParserAdapter(mapper).parse(
                new ParserContext("hdfc.csv", StatementFormat.CSV, bytes, "sha", null, null, null, false, false));

        assertThat(doc.metadata().getBankName()).isEqualTo("HDFC Bank");
        assertThat(doc.metadata().getOpeningBalance()).isEqualByComparingTo("10000.00");
        assertThat(doc.metadata().getClosingBalance()).isEqualByComparingTo("9600.00");
        assertThat(doc.rows()).hasSize(2);
        assertThat(doc.rows().get(0).getDirection()).isEqualTo("DEBIT");
        assertThat(doc.rows().get(0).getAmount()).isEqualByComparingTo("450.00");
        assertThat(doc.rows().get(1).getDirection()).isEqualTo("CREDIT");
        assertThat(doc.rows().get(1).getAmount()).isEqualByComparingTo("50.00");

        // Federal Bank header must NOT be hijacked by merchant "BOB'S BAKERY"
        String fedCsv = "Federal Bank Statement XX2299\nTxn Date,Description,Debit,Credit\n15/08/2026,POS BOB'S BAKERY BLR,220.00,\n";
        ParsedStatementDocument fedDoc = new CsvParserAdapter(mapper).parse(
                new ParserContext("stmt.csv", StatementFormat.CSV, fedCsv.getBytes(StandardCharsets.UTF_8), "s", null, null, null, false, false));
        assertThat(fedDoc.metadata().getBankName()).isEqualTo("Federal Bank");
    }

    @Test
    void parsesXlsAndXlsxCreditCardAndBankWorkbooks() throws Exception {
        byte[] xlsxBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("Statement");
            sheet.createRow(0).createCell(0).setCellValue("ICICI Bank Credit Card Statement XX9182");
            sheet.createRow(1).createCell(0).setCellValue("Total Amount Due: 4250.00");
            var hdr = sheet.createRow(2);
            hdr.createCell(0).setCellValue("Date");
            hdr.createCell(1).setCellValue("Particulars");
            hdr.createCell(2).setCellValue("Amount");
            hdr.createCell(3).setCellValue("Dr/Cr");
            var r1 = sheet.createRow(3);
            r1.createCell(0).setCellValue("10/08/2026");
            r1.createCell(1).setCellValue("AMAZON RETAIL INDIA");
            r1.createCell(2).setCellValue(4250.00);
            r1.createCell(3).setCellValue("DR");
            wb.write(out);
            xlsxBytes = out.toByteArray();
        }
        var validXlsx = validator.validate("icici_cc.xlsx", xlsxBytes);
        assertThat(validXlsx.format()).isEqualTo(StatementFormat.XLSX);
        ParsedStatementDocument xlsxDoc = new ExcelStatementParser(mapper).parse(
                new ParserContext("icici_cc.xlsx", StatementFormat.XLSX, xlsxBytes, validXlsx.sha256(), null, null, null, false, false));
        assertThat(xlsxDoc.metadata().getStatementKind()).isEqualTo(StatementKind.CREDIT_CARD);
        assertThat(xlsxDoc.metadata().getTotalAmountDue()).isEqualByComparingTo("4250.00");
        assertThat(xlsxDoc.rows()).hasSize(1);
        assertThat(xlsxDoc.rows().get(0).getMerchant()).containsIgnoringCase("AMAZON");

        byte[] xlsBytes;
        try (HSSFWorkbook wb = new HSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            var s = wb.createSheet("SBI");
            s.createRow(0).createCell(0).setCellValue("State Bank of India");
            var h = s.createRow(1);
            h.createCell(0).setCellValue("Txn Date");
            h.createCell(1).setCellValue("Description");
            h.createCell(2).setCellValue("Debit");
            h.createCell(3).setCellValue("Credit");
            var r = s.createRow(2);
            r.createCell(0).setCellValue("11/08/2026");
            r.createCell(1).setCellValue("BESCOM BILL");
            r.createCell(2).setCellValue("1200.00");
            wb.write(out);
            xlsBytes = out.toByteArray();
        }
        var validXls = validator.validate("sbi.xls", xlsBytes);
        assertThat(validXls.format()).isEqualTo(StatementFormat.XLS);
        ParsedStatementDocument xlsDoc = new ExcelStatementParser(mapper).parse(
                new ParserContext("sbi.xls", StatementFormat.XLS, xlsBytes, validXls.sha256(), null, null, null, false, false));
        assertThat(xlsDoc.metadata().getBankName()).isEqualTo("State Bank of India");
        assertThat(xlsDoc.rows()).hasSize(1);
    }

    @Test
    void parsesOfxMt940AndCamt053AndBlocksXxeXml() {
        String ofx = "OFXHEADER:100\n<OFX><BANKMSGSRSV1><STMTTRNRS><STMTRS><CURDEF>USD"
                + "<BANKACCTFROM><ACCTID>XXXX7788</ACCTID></BANKACCTFROM>"
                + "<STMTTRN><TRNTYPE>DEBIT<DTPOSTED>20260812120000<TRNAMT>-45.20<FITID>FIT9911<NAME>WHOLE FOODS<MEMO>GROCERY</STMTTRN>"
                + "</STMTRS></STMTTRNRS></BANKMSGSRSV1></OFX>";
        ParsedStatementDocument ofxDoc = new OfxQfxStatementParser(profiles, classifier).parse(
                new ParserContext("chase.ofx", StatementFormat.OFX, ofx.getBytes(StandardCharsets.UTF_8), "s", null, null, null, false, false));
        assertThat(ofxDoc.metadata().getCurrency()).isEqualTo("USD");
        assertThat(ofxDoc.rows()).hasSize(1);
        assertThat(ofxDoc.rows().get(0).getReferenceNumber()).isEqualTo("FIT9911");
        assertThat(ofxDoc.rows().get(0).getAmount()).isEqualByComparingTo("45.20");

        String mt940 = ":20:STMT2608\n:25:HDFC0001234\n:60F:C260801INR50000,00\n"
                + ":61:2608050805D1500,50NTRFUTR112233\n:86:UPI ZOMATO FOOD\n:62F:C260831INR48499,50\n";
        ParsedStatementDocument mtDoc = new Mt940StatementParser(profiles, classifier).parse(
                new ParserContext("stmt.sta", StatementFormat.MT940, mt940.getBytes(StandardCharsets.UTF_8), "s", null, null, null, false, false));
        assertThat(mtDoc.metadata().getOpeningBalance()).isEqualByComparingTo("50000.00");
        assertThat(mtDoc.metadata().getClosingBalance()).isEqualByComparingTo("48499.50");
        assertThat(mtDoc.rows()).hasSize(1);
        assertThat(mtDoc.rows().get(0).getAmount()).isEqualByComparingTo("1500.50");

        String camt = "<?xml version=\"1.0\"?><Document><BkToCstmrStmt><Stmt><Ntry>"
                + "<Amt Ccy=\"INR\">2500.00</Amt><CdtDbtInd>DBIT</CdtDbtInd>"
                + "<BookgDt><Dt>2026-08-14</Dt></BookgDt><AddtlNtryInf>NEFT ACME RENT</AddtlNtryInf>"
                + "</Ntry></Stmt></BkToCstmrStmt></Document>";
        ParsedStatementDocument camtDoc = new Camt053StatementParser(profiles, classifier).parse(
                new ParserContext("axis_camt.xml", StatementFormat.CAMT053, camt.getBytes(StandardCharsets.UTF_8), "s", null, null, null, false, false));
        assertThat(camtDoc.rows()).hasSize(1);
        assertThat(camtDoc.rows().get(0).getDirection()).isEqualTo("DEBIT");

        String xxe = "<!DOCTYPE foo [<!ENTITY xxe SYSTEM \"file:///etc/passwd\">]><Document><BkToCstmrStmt>&xxe;</BkToCstmrStmt></Document>";
        assertThatThrownBy(() -> new Camt053StatementParser(profiles, classifier).parse(
                new ParserContext("evil.xml", StatementFormat.CAMT053, xxe.getBytes(StandardCharsets.UTF_8), "s", null, null, null, false, false)))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
