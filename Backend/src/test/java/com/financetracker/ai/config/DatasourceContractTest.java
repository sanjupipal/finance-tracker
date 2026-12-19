package com.financetracker.ai.config;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

/** The DB_* contract must win in every profile, with SPRING_DATASOURCE_* as the fallback. */
class DatasourceContractTest {

    private ApplicationContextRunner runner(String profile) {
        return new ApplicationContextRunner()
                .withInitializer(new ConfigDataApplicationContextInitializer())
                .withPropertyValues("spring.profiles.active=" + profile,
                        "SPRING_DATASOURCE_URL=jdbc:postgresql://legacy/db",
                        "SPRING_DATASOURCE_USERNAME=legacy-user",
                        "SPRING_DATASOURCE_PASSWORD=legacy-pass");
    }

    @ParameterizedTest
    @ValueSource(strings = {"default", "prod", "docker"})
    void dbVariablesOverrideLegacyNames(String profile) {
        runner(profile)
                .withPropertyValues("DB_URL=jdbc:postgresql://new/db", "DB_USERNAME=new-user",
                        "DB_PASSWORD=new-pass")
                .run(context -> {
                    var env = context.getEnvironment();
                    assertThat(env.getProperty("spring.datasource.url")).isEqualTo("jdbc:postgresql://new/db");
                    assertThat(env.getProperty("spring.datasource.username")).isEqualTo("new-user");
                    assertThat(env.getProperty("spring.datasource.password")).isEqualTo("new-pass");
                });
    }

    @ParameterizedTest
    @ValueSource(strings = {"default", "prod", "docker"})
    void legacyNamesStillWork(String profile) {
        runner(profile).run(context -> {
            var env = context.getEnvironment();
            assertThat(env.getProperty("spring.datasource.url")).isEqualTo("jdbc:postgresql://legacy/db");
            assertThat(env.getProperty("spring.datasource.username")).isEqualTo("legacy-user");
            assertThat(env.getProperty("spring.datasource.password")).isEqualTo("legacy-pass");
        });
    }
}
