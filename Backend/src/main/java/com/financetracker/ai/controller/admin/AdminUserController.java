package com.financetracker.ai.controller.admin;

import com.financetracker.ai.config.CurrentUser;
import com.financetracker.ai.dto.AdminUserResponse;
import com.financetracker.ai.dto.ChangeRoleRequest;
import com.financetracker.ai.service.AdminUserService;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** ADMIN-only account management. Enforced by SecurityConfig (/api/v1/admin/**). */
@RestController
@RequestMapping("/api/v1/admin/users")
public class AdminUserController {

  private final AdminUserService adminUserService;

  public AdminUserController(AdminUserService adminUserService) {
    this.adminUserService = adminUserService;
  }

  @GetMapping
  public List<AdminUserResponse> listUsers() {
    return adminUserService.listUsers();
  }

  @PatchMapping("/{id}/role")
  public AdminUserResponse changeRole(@PathVariable String id, @Valid @RequestBody ChangeRoleRequest request) {
    return adminUserService.changeRole(CurrentUser.requireUserId(), id, request.role());
  }
}
