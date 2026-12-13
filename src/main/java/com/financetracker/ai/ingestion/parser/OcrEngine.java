package com.financetracker.ai.ingestion.parser;

import java.awt.image.BufferedImage;

/**
 * Pluggable OCR abstraction allowing native Tesseract execution in production
 * and deterministic synthetic OCR stubs in offline unit/integration tests.
 */
public interface OcrEngine {

    boolean isAvailable();

    String extractText(BufferedImage image, String language);
}
