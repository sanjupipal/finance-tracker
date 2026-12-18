package com.financetracker.ai.dto.me;

import java.time.Instant;

/** A signed-in session of the caller. {@code id} is an opaque handle, never the real session id or cookie. */
public record SessionDto(String id, Instant createdAt, Instant lastAccessAt, Instant expiresAt, boolean current) {}
