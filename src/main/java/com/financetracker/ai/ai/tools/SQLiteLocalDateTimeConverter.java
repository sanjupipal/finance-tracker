package com.financetracker.ai.ai.tools;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

import java.time.LocalDateTime;
import java.time.ZoneOffset;

@Converter
public class SQLiteLocalDateTimeConverter
        implements AttributeConverter<LocalDateTime, Long> {

    @Override
    public Long convertToDatabaseColumn(LocalDateTime attribute) {
        if (attribute == null) {
            return null;
        }

        return attribute
                .toInstant(ZoneOffset.UTC)
                .toEpochMilli();
    }

    @Override
    public LocalDateTime convertToEntityAttribute(Long value) {
        if (value == null) {
            return null;
        }

        return LocalDateTime.ofInstant(
                java.time.Instant.ofEpochMilli(value),
                ZoneOffset.UTC
        );
    }
}