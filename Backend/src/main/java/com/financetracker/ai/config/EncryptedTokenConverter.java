package com.financetracker.ai.config;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import lombok.extern.slf4j.Slf4j;

@Slf4j
@Converter
public class EncryptedTokenConverter implements AttributeConverter<String, String> {

    @Override
    public String convertToDatabaseColumn(String attribute) {
        if (attribute == null || attribute.isBlank()) {
            return attribute;
        }
        TokenCryptoService crypto = TokenCryptoService.current();
        if (crypto == null || !crypto.isConfigured()) {
            throw new IllegalStateException(
                    "APP_TOKEN_ENCRYPTION_KEY must be configured before storing OAuth tokens.");
        }
        return crypto.encrypt(attribute);
    }

    @Override
    public String convertToEntityAttribute(String dbData) {
        if (dbData == null || dbData.isBlank()) {
            return dbData;
        }
        TokenCryptoService crypto = TokenCryptoService.current();
        if (crypto == null || !crypto.isConfigured()) {
            return null;
        }
        try {
            return crypto.decrypt(dbData);
        } catch (IllegalStateException ex) {
            log.warn("Stored OAuth token could not be decrypted with active APP_TOKEN_ENCRYPTION_KEY; re-authentication required.");
            return null;
        }
    }
}
