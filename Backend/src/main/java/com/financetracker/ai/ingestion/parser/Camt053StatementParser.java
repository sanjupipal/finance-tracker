package com.financetracker.ai.ingestion.parser;

import com.financetracker.ai.ingestion.model.CanonicalStatementRow;
import com.financetracker.ai.ingestion.model.ParsedStatementDocument;
import com.financetracker.ai.ingestion.model.StatementFormat;
import com.financetracker.ai.ingestion.model.StatementMetadata;
import com.financetracker.ai.ingestion.normalize.FinancialDateParser;
import com.financetracker.ai.ingestion.normalize.TransactionSemanticsClassifier;
import com.financetracker.ai.ingestion.profile.BankProfileRegistry;
import com.financetracker.ai.ingestion.security.FileValidationService;
import java.io.ByteArrayInputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.springframework.stereotype.Component;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

/** Parses ISO 20022 CAMT.053 XML bank statements with strict XXE hardening. */
@Component
public class Camt053StatementParser implements StatementParser {

    private final BankProfileRegistry profileRegistry;
    private final TransactionSemanticsClassifier classifier;

    public Camt053StatementParser(BankProfileRegistry profileRegistry, TransactionSemanticsClassifier classifier) {
        this.profileRegistry = profileRegistry;
        this.classifier = classifier;
    }

    @Override
    public boolean supports(StatementFormat format) {
        return format == StatementFormat.CAMT053;
    }

    @Override
    public String version() {
        return "camt053-1.0";
    }

    @Override
    public ParsedStatementDocument parse(ParserContext ctx) {
        String text = new String(ctx.bytes(), StandardCharsets.UTF_8);
        var det = profileRegistry.detect(ctx.fileName(), text, ctx.bankHint(), ctx.kindHint());
        StatementMetadata meta = new StatementMetadata();
        meta.setFileName(ctx.fileName());
        meta.setFileSha256(ctx.sha256());
        meta.setFileSize(ctx.bytes().length);
        meta.setFormat(StatementFormat.CAMT053);
        meta.setStatementKind(det.statementKind());
        meta.setBankName(det.bankName());
        meta.setCurrency(det.currency());
        meta.setParserVersion(version());

        List<CanonicalStatementRow> rows = new ArrayList<>();
        try {
            Document doc = parseSecureXml(ctx.bytes());
            String iban = firstTagText(doc, "IBAN");
            if (iban != null && iban.length() >= 4) meta.setAccountHint(iban.substring(iban.length() - 4));
            String stmtCcy = firstTagText(doc, "Ccy");
            if (stmtCcy != null) meta.setCurrency(stmtCcy);
            readBalances(doc, meta);
            readEntries(doc, meta, rows);
        } catch (Exception e) {
            throw new IllegalArgumentException("Unable to parse CAMT.053 XML statement: " + e.getMessage(), e);
        }
        return new ParsedStatementDocument(meta, FileValidationService.maskSensitiveText(text), rows);
    }

    private void readBalances(Document doc, StatementMetadata meta) {
        NodeList bals = doc.getElementsByTagNameNS("*", "Bal");
        for (int i = 0; i < bals.getLength(); i++) {
            Element el = (Element) bals.item(i);
            String cd = firstTagText(el, "Cd");
            String amtRaw = firstTagText(el, "Amt");
            String ind = firstTagText(el, "CdtDbtInd");
            if (amtRaw == null) continue;
            BigDecimal bal = new BigDecimal(amtRaw.trim()).setScale(2, RoundingMode.HALF_UP);
            if ("DBIT".equalsIgnoreCase(ind)) bal = bal.negate();
            if ("OPBD".equalsIgnoreCase(cd) || "PRCD".equalsIgnoreCase(cd)) meta.setOpeningBalance(bal);
            if ("CLBD".equalsIgnoreCase(cd)) meta.setClosingBalance(bal);
        }
    }

    private void readEntries(Document doc, StatementMetadata meta, List<CanonicalStatementRow> rows) {
        NodeList entries = doc.getElementsByTagNameNS("*", "Ntry");
        for (int i = 0; i < entries.getLength() && rows.size() < 20_000; i++) {
            Element el = (Element) entries.item(i);
            NodeList amtNodes = el.getElementsByTagNameNS("*", "Amt");
            if (amtNodes.getLength() == 0) continue;
            Element amtEl = (Element) amtNodes.item(0);
            BigDecimal amt = new BigDecimal(amtEl.getTextContent().trim()).abs().setScale(2, RoundingMode.HALF_UP);
            if (amt.compareTo(BigDecimal.ZERO) == 0) continue;
            String ccy = amtEl.hasAttribute("Ccy") ? amtEl.getAttribute("Ccy") : meta.getCurrency();
            String ind = firstTagText(el, "CdtDbtInd");
            boolean isCredit = "CRDT".equalsIgnoreCase(ind);
            LocalDateTime bookDt = FinancialDateParser.parseDateTime(firstTagText(el, "BookgDt"), false, null, null, false);
            LocalDate valDt = FinancialDateParser.parseLocalDate(firstTagText(el, "ValDt"), false, null, null, false);
            String ref = firstNonBlank(firstTagText(el, "AcctSvcrRef"), firstTagText(el, "NtryRef"));
            String desc = firstNonBlank(
                    firstTagText(el, "Ustrd"),
                    firstNonBlank(firstTagText(el, "AddtlNtryInf"), firstTagText(el, "Nm")));

            CanonicalStatementRow row = new CanonicalStatementRow();
            row.setRowIndex(rows.size());
            row.setSourcePage(1);
            row.setSourceRow(i + 1);
            row.setExtractionMethod("CAMT053_XML");
            row.setTxDate(bookDt);
            row.setTxDateIso(bookDt != null ? bookDt.format(FinancialDateParser.SQLITE_TS) : null);
            row.setValueDate(valDt);
            row.setDescription(desc != null ? desc : "CAMT.053 Entry");
            row.setReferenceNumber(ref);
            row.setAmount(amt);
            row.setCurrency(ccy);
            row.setDirection(isCredit ? "CREDIT" : "DEBIT");
            row.setDebitAmount(isCredit ? null : amt);
            row.setCreditAmount(isCredit ? amt : null);
            row.setBankName(meta.getBankName());
            row.setAccountIdentifier(meta.getAccountHint());
            row.setConfidence(BigDecimal.valueOf(0.98));
            classifier.classify(row, meta.getStatementKind());
            rows.add(row);
        }
    }

    private static Document parseSecureXml(byte[] bytes) throws Exception {
        DocumentBuilderFactory dbf = DocumentBuilderFactory.newInstance();
        dbf.setNamespaceAware(true);
        dbf.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        dbf.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        dbf.setFeature("http://xml.org/sax/features/external-general-entities", false);
        dbf.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
        dbf.setAttribute(XMLConstants.ACCESS_EXTERNAL_DTD, "");
        dbf.setAttribute(XMLConstants.ACCESS_EXTERNAL_SCHEMA, "");
        return dbf.newDocumentBuilder().parse(new ByteArrayInputStream(bytes));
    }

    private static String firstTagText(Document doc, String local) {
        NodeList list = doc.getElementsByTagNameNS("*", local);
        return list.getLength() > 0 ? list.item(0).getTextContent().trim() : null;
    }

    private static String firstTagText(Element el, String local) {
        NodeList list = el.getElementsByTagNameNS("*", local);
        return list.getLength() > 0 ? list.item(0).getTextContent().trim() : null;
    }

    private static String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : b;
    }
}
