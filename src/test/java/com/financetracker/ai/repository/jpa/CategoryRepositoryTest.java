package com.financetracker.ai.repository.jpa;

import static org.assertj.core.api.Assertions.assertThat;

import com.financetracker.ai.domain.entity.Category;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.test.context.TestPropertySource;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:sqlite::memory:?cache=shared",
        "spring.datasource.driver-class-name=org.sqlite.JDBC"
})
class CategoryRepositoryTest {

    @Autowired
    private CategoryRepository categories;

    @Test
    void persistsAndFindsCategory() {
        categories.saveAndFlush(new Category("T-C1", "Test Dining", "WANTS"));

        var found = categories.findById("T-C1");
        assertThat(found).isPresent();
        assertThat(found.get().getGroupType()).isEqualTo("WANTS");
    }

    @Test
    void findsByGroupType() {
        assertThat(categories.findByGroupType("NEEDS"))
                .extracting(Category::getId)
                .contains("N01", "N02", "N03", "N04");
    }
}
