package com.financetracker.ai.config;

import java.sql.CallableStatement;
import java.sql.Date;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import org.hibernate.type.descriptor.ValueBinder;
import org.hibernate.type.descriptor.ValueExtractor;
import org.hibernate.type.descriptor.WrapperOptions;
import org.hibernate.type.descriptor.java.JavaType;
import org.hibernate.type.descriptor.jdbc.BasicBinder;
import org.hibernate.type.descriptor.jdbc.BasicExtractor;
import org.hibernate.type.descriptor.jdbc.DateJdbcType;

/**
 * Keeps JDBC type code Types.DATE for Hibernate ddl-auto=validate while storing
 * ISO-8601 'yyyy-MM-dd' TEXT in SQLite and decoding legacy epoch-millis values.
 */
public class SQLiteTextDateJdbcType extends DateJdbcType {

    public static final SQLiteTextDateJdbcType INSTANCE = new SQLiteTextDateJdbcType();

    @Override
    public <X> ValueBinder<X> getBinder(JavaType<X> javaType) {
        return new BasicBinder<>(javaType, this) {
            @Override
            protected void doBind(PreparedStatement st, X value, int index, WrapperOptions options)
                    throws SQLException {
                Date d = javaType.unwrap(value, Date.class, options);
                st.setString(index, d.toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE));
            }

            @Override
            protected void doBind(CallableStatement st, X value, String name, WrapperOptions options)
                    throws SQLException {
                Date d = javaType.unwrap(value, Date.class, options);
                st.setString(name, d.toLocalDate().format(DateTimeFormatter.ISO_LOCAL_DATE));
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
                String s = raw.trim();
                LocalDate date;
                if (s.chars().allMatch(Character::isDigit) && s.length() >= 10) {
                    long val = Long.parseLong(s);
                    Instant inst = s.length() <= 10
                            ? Instant.ofEpochSecond(val) : Instant.ofEpochMilli(val);
                    date = LocalDate.ofInstant(inst, ZoneId.systemDefault());
                } else {
                    date = LocalDate.parse(s.length() > 10 ? s.substring(0, 10) : s);
                }
                return javaType.wrap(Date.valueOf(date), options);
            }
        };
    }
}
