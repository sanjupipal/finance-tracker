package com.financetracker.ai.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.fasterxml.jackson.databind.JsonNode;
import com.financetracker.ai.config.AuthPrincipal;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.session.SessionRepository;
import org.springframework.session.jdbc.JdbcIndexedSessionRepository;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Session listing, revocation and password-change revocation over real HTTP against the real Spring Session
 * JDBC tables. The default MockMvc setup excludes Spring Session, so this class registers a
 * {@link JdbcIndexedSessionRepository} bean (what production auto-configures) and builds MockHttpSessions whose
 * id is the id of a stored session, authenticated through the standard security-context attribute.
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(PersonalSettingsOwnershipSessionsIntegrationTest.SessionStore.class)
class PersonalSettingsOwnershipSessionsIntegrationTest extends PersonalSettingsOwnershipSupport {

  @TestConfiguration
  static class SessionStore {
    @Bean
    JdbcIndexedSessionRepository jdbcSessionRepository(JdbcTemplate jdbcTemplate, PlatformTransactionManager tx) {
      return new JdbcIndexedSessionRepository(jdbcTemplate, new TransactionTemplate(tx));
    }
  }

  @Autowired private JdbcIndexedSessionRepository repository;
  private final List<String> createdSessions = new ArrayList<>();

  @AfterEach
  void removeStoredSessions() {
    createdSessions.forEach(repository::deleteById);
  }

  private static <S extends Session> String save(SessionRepository<S> store, String principal) {
    S session = store.createSession();
    session.setAttribute(FindByIndexNameSessionRepository.PRINCIPAL_NAME_INDEX_NAME, principal);
    store.save(session);
    return session.getId();
  }

  private String storedSession(Actor owner) {
    String id = save(repository, owner.id());
    createdSessions.add(id);
    return id;
  }

  /** A MockHttpSession carrying the stored session's id and an authenticated principal for the owner. */
  private MockHttpSession authenticatedAs(Actor owner, String sessionId) {
    MockHttpSession session = new MockHttpSession(null, sessionId);
    SecurityContextImpl context = new SecurityContextImpl(new UsernamePasswordAuthenticationToken(
        new AuthPrincipal(owner.id(), owner.email(), "USER"), null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    session.setAttribute(HttpSessionSecurityContextRepository.SPRING_SECURITY_CONTEXT_KEY, context);
    return session;
  }

  private static Set<String> ids(JsonNode sessions) {
    Set<String> ids = new HashSet<>();
    sessions.forEach(s -> ids.add(s.get("id").asText()));
    return ids;
  }

  private String handleOf(Actor viewer, MockHttpSession viewerSession, boolean wantCurrent) throws Exception {
    for (JsonNode s : fetchData("/api/v1/me/sessions", viewerSession)) {
      if (s.get("current").asBoolean() == wantCurrent) {
        return s.get("id").asText();
      }
    }
    throw new AssertionError("no matching session for " + viewer.email());
  }

  @Test
  void listShowsOnlyTheCallersSessionsWithOpaqueHandlesAndExactlyOneCurrent() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    String aliceCurrent = storedSession(alice);
    String aliceOther = storedSession(alice);
    String bobOnly = storedSession(bob);
    MockHttpSession aliceHttp = authenticatedAs(alice, aliceCurrent);
    MockHttpSession bobHttp = authenticatedAs(bob, bobOnly);

    JsonNode aliceList = fetchData("/api/v1/me/sessions", aliceHttp);
    JsonNode bobList = fetchData("/api/v1/me/sessions", bobHttp);
    assertThat(aliceList).hasSize(2);
    assertThat(aliceList.findValues("current").stream().filter(JsonNode::asBoolean).count()).isEqualTo(1);
    assertThat(bobList).hasSize(1);
    assertThat(ids(aliceList)).doesNotContainAnyElementsOf(ids(bobList)).allMatch(h -> h.matches("[0-9a-f]{32}"));
    String body = text(fetch("/api/v1/me/sessions", aliceHttp)) + text(fetch("/api/v1/me/sessions", bobHttp));
    assertThat(body).doesNotContain(aliceCurrent, aliceOther, bobOnly, alice.id(), bob.id(), alice.email(),
        "JSESSIONID", "SESSION");
    assertThat(fetch("/api/v1/me/sessions", aliceHttp).getResponse().getHeader("Cache-Control")).contains("no-store");
  }

  @Test
  void bobCannotRevokeAlicesSessionByHandleRawIdOrGuessAndAliceCanRevokeOnlyHerOwnOther() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    String aliceCurrent = storedSession(alice);
    String aliceOther = storedSession(alice);
    String bobCurrent = storedSession(bob);
    MockHttpSession aliceHttp = authenticatedAs(alice, aliceCurrent);
    MockHttpSession bobHttp = authenticatedAs(bob, bobCurrent);
    String aliceOtherHandle = handleOf(alice, aliceHttp, false);
    String aliceCurrentHandle = handleOf(alice, aliceHttp, true);
    String bobHandle = handleOf(bob, bobHttp, true);

    for (String attempt : List.of(aliceOtherHandle, aliceCurrentHandle, aliceOther, aliceCurrent, alice.id())) {
      assertThat(code(call(delete("/api/v1/me/sessions/" + attempt), bobHttp, null))).as("Bob revokes %s", attempt)
          .isEqualTo(404);
    }
    assertThat(repository.findById(aliceOther)).isNotNull();
    assertThat(repository.findById(aliceCurrent)).isNotNull();
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", alice.session()))).doesNotContain("SESSION_REVOKED");

    // Alice cannot reach Bob's session either, nor revoke the session she is using.
    assertThat(code(call(delete("/api/v1/me/sessions/" + bobHandle), aliceHttp, null))).isEqualTo(404);
    assertThat(code(call(delete("/api/v1/me/sessions/" + aliceCurrentHandle), aliceHttp, null))).isEqualTo(400);
    assertThat(repository.findById(bobCurrent)).isNotNull();
    assertThat(repository.findById(aliceCurrent)).isNotNull();

    assertThat(code(call(delete("/api/v1/me/sessions/" + aliceOtherHandle), aliceHttp, null))).isEqualTo(204);
    assertThat(repository.findById(aliceOther)).isNull();
    assertThat(repository.findById(aliceCurrent)).isNotNull();
    assertThat(repository.findById(bobCurrent)).isNotNull();
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", alice.session()))).contains("SESSION_REVOKED");
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", bob.session()))).doesNotContain("SESSION_REVOKED");
    // Revoking the same handle twice is a 404, not a server error.
    assertThat(code(call(delete("/api/v1/me/sessions/" + aliceOtherHandle), aliceHttp, null))).isEqualTo(404);
  }

  @Test
  void changingThePasswordRevokesOtherSessionsKeepsTheCurrentOneAndNeverTouchesOtherUsers() throws Exception {
    Actor alice = newActor();
    Actor bob = newActor();
    String aliceCurrent = storedSession(alice);
    String aliceSecond = storedSession(alice);
    String aliceThird = storedSession(alice);
    String bobSession = storedSession(bob);
    MockHttpSession aliceHttp = authenticatedAs(alice, aliceCurrent);

    // A failed attempt revokes nothing.
    assertThat(code(call(post("/api/v1/me/password/change"), aliceHttp,
        Map.of("currentPassword", "Wrong12345", "newPassword", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD))))
        .isEqualTo(400);
    assertThat(repository.findById(aliceSecond)).isNotNull();
    assertThat(repository.findById(aliceThird)).isNotNull();

    assertThat(code(call(post("/api/v1/me/password/change"), aliceHttp,
        Map.of("currentPassword", PASSWORD, "newPassword", NEW_PASSWORD, "confirmPassword", NEW_PASSWORD))))
        .isEqualTo(204);
    assertThat(repository.findById(aliceSecond)).isNull();
    assertThat(repository.findById(aliceThird)).isNull();
    assertThat(repository.findById(aliceCurrent)).isNotNull();
    assertThat(repository.findById(bobSession)).isNotNull();
    assertThat(code(fetch("/api/v1/me/profile", aliceHttp))).isEqualTo(200);
    JsonNode remaining = fetchData("/api/v1/me/sessions", aliceHttp);
    assertThat(remaining).hasSize(1);
    assertThat(remaining.get(0).get("current").asBoolean()).isTrue();
    assertThat(eventTypes(fetchData("/api/v1/me/security-activity", alice.session()))).contains("PASSWORD_CHANGED");
  }
}
