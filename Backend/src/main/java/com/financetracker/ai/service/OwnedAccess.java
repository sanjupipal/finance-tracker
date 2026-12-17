package com.financetracker.ai.service;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.exception.ResourceNotFoundException;
import java.util.Optional;
import java.util.function.Function;

/**
 * Ownership gate for records loaded by id. Records owned by another user are reported as
 * not found, so identifiers cannot be probed across accounts.
 */
public final class OwnedAccess {

  private OwnedAccess() {}

  public static <T> T require(Optional<T> found, Function<T, String> ownerOf, String label, String id) {
    String me = CurrentUser.requireUserId();
    return found
        .filter(entity -> me.equals(ownerOf.apply(entity)))
        .orElseThrow(() -> new ResourceNotFoundException(label + " not found: " + id));
  }

  public static <T> boolean isOwned(T entity, Function<T, String> ownerOf) {
    return entity != null && CurrentUser.requireUserId().equals(ownerOf.apply(entity));
  }
}
