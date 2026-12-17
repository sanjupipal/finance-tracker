package com.financetracker.ai.config;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Dedicated AES-256-GCM encryption engine for bank/credit-card statement PDF passwords.
 * Strictly isolated from APP_TOKEN_ENCRYPTION_KEY (OAuth token key), supports key-versioned
 * envelopes {@code pwd:v<n>:<iv>:<cipher>} and previous-key decryption for seamless key rotation.
 */
@Component
public class DocumentPasswordCryptoService {

    private static final String PREFIX_BASE = "pwd:v";
    private static final String DOMAIN_TAG = "finance-tracker:bank-pdf-password-vault:v1|";
    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;

    private final int activeVersion;
    private final SecretKey activeKey;
    private final Map<Integer, SecretKey> keyRing = new LinkedHashMap<>();
    private final SecureRandom random = new SecureRandom();

    public DocumentPasswordCryptoService(
            @Value("${app.document-password.key:}") String rawActiveKey,
            @Value("${app.document-password.key-version:1}") int activeVersion,
            @Value("${app.document-password.previous-keys:}") String previousKeysCsv) {
        this.activeVersion = Math.max(1, activeVersion);
        this.activeKey = deriveDomainKey(rawActiveKey);
        if (this.activeKey != null) {
            this.keyRing.put(this.activeVersion, this.activeKey);
        }
        loadPreviousKeys(previousKeysCsv);
    }

    public boolean isConfigured() {
        return activeKey != null;
    }

    public int activeKeyVersion() {
        return activeVersion;
    }

    public record EncryptedSecret(String ciphertext, int keyVersion, String maskedHint) {}

    public EncryptedSecret encryptWithMeta(String plaintext) {
        if (plaintext == null || plaintext.isBlank()) {
            throw new IllegalArgumentException("Password must not be blank.");
        }
        if (activeKey == null) {
            throw new IllegalStateException(
                    "APP_DOCUMENT_PASSWORD_KEY must be configured before saving encrypted PDF passwords.");
        }
        try {
            byte[] iv = new byte[IV_BYTES];
            random.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, activeKey, new GCMParameterSpec(TAG_BITS, iv));
            byte[] plainBytes = plaintext.getBytes(StandardCharsets.UTF_8);
            byte[] encrypted = cipher.doFinal(plainBytes);
            Arrays.fill(plainBytes, (byte) 0);
            String payload = PREFIX_BASE + activeVersion + ":"
                    + Base64.getEncoder().encodeToString(iv) + ":"
                    + Base64.getEncoder().encodeToString(encrypted);
            return new EncryptedSecret(payload, activeVersion, buildMaskedHint(plaintext));
        } catch (IllegalStateException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Failed to encrypt bank PDF password", e);
        }
    }

    public String decrypt(String stored) {
        if (stored == null || stored.isBlank()) {
            throw new IllegalStateException("Stored password payload is empty.");
        }
        if (!stored.startsWith(PREFIX_BASE)) {
            throw new IllegalStateException("Invalid encrypted PDF password envelope.");
        }
        String rest = stored.substring(PREFIX_BASE.length());
        String[] parts = rest.split(":", 3);
        if (parts.length != 3) {
            throw new IllegalStateException("Malformed encrypted PDF password envelope.");
        }
        int version;
        try {
            version = Integer.parseInt(parts[0]);
        } catch (NumberFormatException ex) {
            throw new IllegalStateException("Invalid key version in PDF password envelope.");
        }
        SecretKey key = keyRing.getOrDefault(version, activeKey);
        if (key == null) {
            throw new IllegalStateException(
                    "APP_DOCUMENT_PASSWORD_KEY for version " + version + " is not configured.");
        }
        try {
            byte[] iv = Base64.getDecoder().decode(parts[1]);
            byte[] cipherBytes = Base64.getDecoder().decode(parts[2]);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] plainBytes = cipher.doFinal(cipherBytes);
            try {
                return new String(plainBytes, StandardCharsets.UTF_8);
            } finally {
                Arrays.fill(plainBytes, (byte) 0);
            }
        } catch (Exception e) {
            throw new IllegalStateException("Unable to decrypt stored PDF password (check key configuration)");
        }
    }

    public static String buildMaskedHint(String raw) {
        int len = raw != null ? raw.length() : 0;
        return len <= 0 ? "••••" : "•••• (" + len + " chars)";
    }

    private void loadPreviousKeys(String csv) {
        if (csv == null || csv.isBlank()) return;
        for (String token : csv.split(",")) {
            String trimmed = token.trim();
            if (trimmed.isBlank()) continue;
            int idx = trimmed.indexOf(':');
            if (idx > 0) {
                try {
                    int ver = Integer.parseInt(trimmed.substring(0, idx).trim());
                    SecretKey k = deriveDomainKey(trimmed.substring(idx + 1).trim());
                    if (k != null) keyRing.putIfAbsent(ver, k);
                } catch (NumberFormatException ignored) { /* skip malformed */ }
            }
        }
    }

    private static SecretKey deriveDomainKey(String rawKey) {
        if (rawKey == null || rawKey.isBlank()) return null;
        try {
            MessageDigest sha = MessageDigest.getInstance("SHA-256");
            byte[] digest = sha.digest((DOMAIN_TAG + rawKey.trim()).getBytes(StandardCharsets.UTF_8));
            return new SecretKeySpec(digest, "AES");
        } catch (Exception e) {
            throw new IllegalStateException("Unable to derive PDF vault key", e);
        }
    }
}
