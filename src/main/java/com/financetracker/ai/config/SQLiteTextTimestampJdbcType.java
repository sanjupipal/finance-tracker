package com.financetracker.ai.config;

import java.sql.CallableStatement;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import org.hibernate.type.descriptor.ValueBinder;
import org.hibernate.type.descriptor.ValueExtractor;
import org.hibernate.type.descriptor.WrapperOptions;
import org.hibernate.type.descriptor.java.JavaType;
import org.hibernate.type.descriptor.jdbc.BasicBinder;
import org.hibernate.type.descriptor.jdbc.BasicExtractor;
import org.hibernate.type.descriptor.jdbc.TimestampJdbcType;

/**
 * Keeps JDBC type code Types.TIMESTAMP for Hibernate ddl-auto=validate while
 * persisting canonical 'yyyy-MM-dd HH:mm:ss' TEXT in SQLite so string comparisons
 * in PeriodRange/FinanceEngine match JPA-saved rows reliably.
 */
public class SQLiteTextTimestampJdbcType extends TimestampJdbcType {

    public static final SQLiteTextTimestampJdbcType INSTANCE = new SQLiteTextTimestampJdbcType();
    private static final DateTimeFormatter CANONICAL =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");

    @Override
    public <X> ValueBinder<X> getBinder(JavaType<X> javaType) {
        return new BasicBinder<>(javaType, this) {
            @Override
            protected void doBind(PreparedStatement st, X value, int index, WrapperOptions options)
                    throws SQLException {
                Timestamp ts = javaType.unwrap(value, Timestamp.class, options);
                st.setString(index, ts.toLocalDateTime().format(CANONICAL));
            }

            @Override
            protected void doBind(CallableStatement st, X value, String name, WrapperOptions options)
                    throws SQLException {
                Timestamp ts = javaType.unwrap(value, Timestamp.class, options);
                st.setString(name, ts.toLocalDateTime().format(CANONICAL));
            }
        };
    }

    @Override
    public <X> ValueExtractor<X> getExtractor(JavaType<X> javaType) {
        return new BasicExtractor<>(javaType, this) {
            @Override
            protected X doExtract(ResultSet rs, int paramIndex, WrapperOptions options)
                    throws SQLException {
                return parseRaw(rs.getString(paramIndex), options);
            }

            @Override
            protected X doExtract(CallableStatement statement, int index, WrapperOptions options)
                    throws SQLException {
                return parseRaw(statement.getString(index), options);
            }

            @Override
            protected X doExtract(CallableStatement statement, String name, WrapperOptions options)
                    throws SQLException {
                return parseRaw(statement.getString(name), options);
            }

            private X parseRaw(String raw, WrapperOptions options) {
                if (raw == null || raw.isBlank()) {
                    return null;
                }
                LocalDateTime ldt = decodeDateTime(raw);
                return javaType.wrap(Timestamp.valueOf(ldt), options);
            }
        };
    }

    static LocalDateTime decodeDateTime(String raw) {
        String s = raw.trim();
        if (s.chars().allMatch(Character::isDigit) && s.length() >= 10) {
            long val = Long.parseLong(s);
            Instant inst = s.length() <= 10 ? Instant.ofEpochSecond(val) : Instant.ofEpochMilli(val);
            return LocalDateTime.ofInstant(inst, ZoneId.systemDefault());
        }
        if (s.length() == 10) {
            return LocalDate.parse(s).atStartOfDay();
        }
        String norm = s.length() > 19 ? s.substring(0, 19) : s;
        return LocalDateTime.parse(norm.replace('T', ' '), CANONICAL);
    }
}
