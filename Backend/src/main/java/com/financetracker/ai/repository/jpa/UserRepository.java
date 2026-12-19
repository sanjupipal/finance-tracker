package com.financetracker.ai.repository.jpa;

import com.financetracker.ai.domain.entity.User;
import java.util.Optional;
import java.time.LocalDateTime;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

public interface UserRepository extends JpaRepository<User, String> {

  @Query("SELECT u FROM User u WHERE LOWER(u.email) = LOWER(:email)")
  Optional<User> findByEmailNormalized(@Param("email") String email);

  @Query("SELECT CASE WHEN COUNT(u) > 0 THEN true ELSE false END FROM User u WHERE LOWER(u.email) = LOWER(:email)")
  boolean existsByEmailNormalized(@Param("email") String email);

  long countByRole(String role);

  /**
   * Targeted write of the credential only. Saving a previously loaded entity would write every column
   * back and silently revert a concurrent role, name or last-login change.
   */
  @Transactional
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query("UPDATE User u SET u.passwordHash = :hash, u.updatedAt = :now WHERE u.id = :id")
  int updatePasswordHash(@Param("id") String id, @Param("hash") String hash, @Param("now") LocalDateTime now);

  /** Targeted write for the same reason: a sign-in must not revert a concurrent account change. */
  @Transactional
  @Modifying
  @Query("UPDATE User u SET u.lastLoginAt = :now, u.updatedAt = :now WHERE u.id = :id")
  int updateLastLoginAt(@Param("id") String id, @Param("now") LocalDateTime now);
}
