package com.financetracker.ai.config;

import org.hibernate.boot.model.TypeContributions;
import org.hibernate.boot.model.TypeContributor;
import org.hibernate.service.ServiceRegistry;

/** Registers canonical SQLite TEXT temporal JdbcTypes into Hibernate's registry. */
public class SQLiteTemporalTypeContributor implements TypeContributor {

    @Override
    public void contribute(TypeContributions typeContributions, ServiceRegistry serviceRegistry) {
        typeContributions.contributeJdbcType(SQLiteTextTimestampJdbcType.INSTANCE);
        typeContributions.contributeJdbcType(SQLiteTextDateJdbcType.INSTANCE);
    }
}
