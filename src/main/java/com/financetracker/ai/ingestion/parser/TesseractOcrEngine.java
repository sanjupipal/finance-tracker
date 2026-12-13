package com.financetracker.ai.ingestion.parser;

import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import javax.imageio.ImageIO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Tesseract CLI-based OCR engine with cached binary probe, deadlock-free async stream draining,
 * bounded 30s subprocess timeout, grayscale contrast stretching, and temp file hygiene.
 */
@Component
public class TesseractOcrEngine implements OcrEngine {

    private static final Logger log = LoggerFactory.getLogger(TesseractOcrEngine.class);
    private final String command;
    private volatile Boolean cachedAvailable;

    public TesseractOcrEngine(@Value("${app.statement.ocr.command:tesseract}") String command) {
        this.command = command;
    }

    @Override
    public boolean isAvailable() {
        Boolean cached = cachedAvailable;
        if (cached != null) return cached;
        boolean ok;
        try {
            Process p = new ProcessBuilder(command, "--version").redirectErrorStream(true).start();
            p.getInputStream().readAllBytes();
            ok = p.waitFor(3, TimeUnit.SECONDS) && p.exitValue() == 0;
        } catch (Exception ex) {
            ok = false;
        }
        cachedAvailable = ok;
        return ok;
    }

    @Override
    public String extractText(BufferedImage source, String language) {
        if (source == null || !isAvailable()) return "";
        BufferedImage prepared = preprocessForOcr(source);
        Path tmp = null;
        Process proc = null;
        try {
            tmp = Files.createTempFile("stmt-ocr-", ".png");
            ImageIO.write(prepared, "png", tmp.toFile());
            String lang = (language == null || language.isBlank()) ? "eng" : language;
            proc = new ProcessBuilder(command, tmp.toAbsolutePath().toString(), "stdout", "-l", lang, "--psm", "6")
                    .redirectErrorStream(false)
                    .start();

            Process running = proc;
            CompletableFuture<byte[]> stdoutFuture = CompletableFuture.supplyAsync(() -> {
                try { return running.getInputStream().readAllBytes(); } catch (IOException e) { return new byte[0]; }
            });
            CompletableFuture<Void> stderrDrain = CompletableFuture.runAsync(() -> {
                try { running.getErrorStream().readAllBytes(); } catch (IOException ignored) { /* drain */ }
            });

            boolean finished = proc.waitFor(30, TimeUnit.SECONDS);
            if (!finished) {
                proc.destroyForcibly();
                log.warn("Tesseract OCR timed out after 30s");
                return "";
            }
            stderrDrain.get(2, TimeUnit.SECONDS);
            byte[] out = stdoutFuture.get(2, TimeUnit.SECONDS);
            return new String(out, StandardCharsets.UTF_8);
        } catch (Exception ex) {
            if (proc != null) proc.destroyForcibly();
            log.warn("Tesseract OCR failed: {}", ex.getMessage());
            return "";
        } finally {
            if (tmp != null) {
                try { Files.deleteIfExists(tmp); } catch (IOException ignored) { /* cleanup */ }
            }
        }
    }

    /** Grayscale + simple histogram contrast stretch to improve low-contrast scan legibility. */
    public static BufferedImage preprocessForOcr(BufferedImage src) {
        int w = src.getWidth();
        int h = src.getHeight();
        BufferedImage gray = new BufferedImage(w, h, BufferedImage.TYPE_BYTE_GRAY);
        Graphics2D g = gray.createGraphics();
        g.setColor(Color.WHITE);
        g.fillRect(0, 0, w, h);
        g.drawImage(src, 0, 0, null);
        g.dispose();

        int min = 255, max = 0;
        byte[] data = ((java.awt.image.DataBufferByte) gray.getRaster().getDataBuffer()).getData();
        for (byte b : data) {
            int v = b & 0xFF;
            if (v < min) min = v;
            if (v > max) max = v;
        }
        int span = Math.max(1, max - min);
        if (span > 10 && span < 230) {
            for (int i = 0; i < data.length; i++) {
                data[i] = (byte) Math.min(255, Math.max(0, ((data[i] & 0xFF) - min) * 255 / span));
            }
        }
        return gray;
    }
}
