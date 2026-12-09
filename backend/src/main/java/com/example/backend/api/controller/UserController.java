package com.example.backend.api.controller;

import com.example.backend.application.dto.user.*;
import com.example.backend.application.dto.user.mfa.BackupCodesResponse;
import com.example.backend.application.dto.user.mfa.MfaEnableRequest;
import com.example.backend.application.dto.user.mfa.MfaStatusResponse;
import com.example.backend.application.dto.user.mfa.MfaSetupResponse;
import com.example.backend.application.dto.user.password.ChangePasswordRequest;
import com.example.backend.application.dto.user.password.PasswordResetResponse;
import com.example.backend.application.service.MfaService;
import com.example.backend.application.service.UserPreferencesService;
import com.example.backend.application.service.UserAdminService;
import com.example.backend.application.service.UserService;
import com.example.backend.application.dto.user.admin.AdminUserDtos;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserController {
    private final UserService userService;
    private final MfaService mfaService;
    private final UserPreferencesService userPreferencesService;
    private final UserAdminService userAdminService;
    private final com.example.backend.application.service.InitialCredentialsService initialCredentials;
    private final com.example.backend.application.service.UserAvatarService avatarService;

    @GetMapping("/me")
    public ResponseEntity<UserResponse> getCurrentUser(Authentication authentication) {
        return ResponseEntity.ok(userService.getCurrentUser(authentication.getName()));
    }

    @PutMapping("/me")
    public ResponseEntity<UserResponse> updateCurrentUser(
            Authentication authentication,
            @Valid @RequestBody UserProfileUpdateRequest request) {
        return ResponseEntity.ok(userService.updateCurrentUser(authentication.getName(), request));
    }

    /**
     * Sets an uploaded picture (PNG, JPEG or WebP, at most 512 KB) as the account's avatar. The body is the image
     * itself; its type is read from the file, not from the request.
     */
    @PutMapping(value = "/me/avatar", consumes = MediaType.ALL_VALUE)
    public ResponseEntity<UserResponse> uploadAvatar(Authentication authentication, @RequestBody byte[] image) {
        return ResponseEntity.ok(avatarService.upload(authentication.getName(), image));
    }

    /** The picture the account uploaded, for its own avatar. */
    @GetMapping("/me/avatar")
    public ResponseEntity<byte[]> avatar(Authentication authentication) {
        return avatarService.find(authentication.getName())
                .map(picture -> ResponseEntity.ok()
                        .contentType(MediaType.parseMediaType(picture.contentType()))
                        .header("X-Content-Type-Options", "nosniff")
                        .header("Content-Security-Policy", "default-src 'none'")
                        .cacheControl(CacheControl.noCache().cachePrivate())
                        .body(picture.data()))
                .orElse(ResponseEntity.notFound().build());
    }

    /** Replaces the first-start credentials of the built-in administrator; answers a new access token. */
    @PutMapping("/me/initial-credentials")
    public ResponseEntity<com.example.backend.application.dto.auth.AuthResponse> replaceInitialCredentials(
            @Valid @RequestBody InitialCredentialsRequest request, Authentication authentication) {
        return ResponseEntity.ok(initialCredentials.replace(authentication.getName(), request));
    }

    @PutMapping("/me/theme")
    public ResponseEntity<UserResponse> updateTheme(
            Authentication authentication,
            @RequestBody Map<String, Object> themeConfig) {
        return ResponseEntity.ok(userPreferencesService.updateThemeConfig(authentication.getName(), themeConfig));
    }

    @PostMapping("/me/onboarding")
    public ResponseEntity<UserResponse> completeOnboarding(Authentication authentication) {
        return ResponseEntity.ok(userService.completeOnboarding(authentication.getName()));
    }

    @PutMapping("/me/password")
    public ResponseEntity<Void> changePassword(
            Authentication authentication,
            @Valid @RequestBody ChangePasswordRequest request) {
        userService.changePassword(authentication.getName(), request);
        return ResponseEntity.ok().build();
    }

    @GetMapping("/me/mfa/setup")
    public ResponseEntity<MfaSetupResponse> setupMfa(Authentication authentication) {
        String qrCodeUri = mfaService.generateQrCodeUri(authentication.getName());

        MfaSetupResponse response = MfaSetupResponse.builder()
                .qrCodeUri(qrCodeUri)
                .build();

        return ResponseEntity.ok(response);
    }

    @GetMapping("/me/mfa")
    public ResponseEntity<MfaStatusResponse> mfaStatus(Authentication authentication) {
        return ResponseEntity.ok(mfaService.status(authentication.getName()));
    }

    /** Turns two-step login on and returns the backup codes, which are shown only this once. */
    @PostMapping("/me/mfa/enable")
    public ResponseEntity<BackupCodesResponse> enableMfa(
            Authentication authentication,
            @Valid @RequestBody MfaEnableRequest request) {
        return ResponseEntity.ok(new BackupCodesResponse(mfaService.enableMfa(authentication.getName(), request.getCode())));
    }

    @PostMapping("/me/mfa/backup-codes")
    public ResponseEntity<BackupCodesResponse> regenerateBackupCodes(
            Authentication authentication,
            @Valid @RequestBody MfaEnableRequest request) {
        return ResponseEntity.ok(new BackupCodesResponse(mfaService.regenerateBackupCodes(authentication.getName(), request.getCode())));
    }

    @PostMapping("/me/mfa/disable")
    public ResponseEntity<Void> disableMfa(
            Authentication authentication,
            @Valid @RequestBody MfaEnableRequest request) {
        mfaService.disableMfa(authentication.getName(), request.getCode());
        return ResponseEntity.ok().build();
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<UserResponse>> getAllUsers() {
        return ResponseEntity.ok(userService.getAllUsers());
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> updateUserAsAdmin(
            @PathVariable UUID id,
            @Valid @RequestBody AdminUserUpdateRequest request,
            Authentication authentication) {
        return ResponseEntity.ok(userService.updateUserAsAdmin(id, request, authentication.getName()));
    }

    /** Turns off a user's two-step login and removes their passkeys, for a lost device. */
    @PostMapping("/{id}/two-step/reset")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<UserResponse> resetTwoStepLogin(@PathVariable UUID id, Authentication authentication) {
        return ResponseEntity.ok(userService.resetTwoStepLogin(id, authentication.getName()));
    }

    @PostMapping("/{id}/password-reset-request")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<PasswordResetResponse> requestPasswordReset(@PathVariable UUID id) {
        String resetLink = userService.generatePasswordResetToken(id);

        PasswordResetResponse response = PasswordResetResponse.builder()
                .resetLink(resetLink)
                .message("Password reset link generated. You can copy the link or wait for a dedicated email to arrive.")
                .build();

        return ResponseEntity.ok(response);
    }

    /** Makes an account; the person sets the password with the link that comes back (it is also e-mailed). */
    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<AdminUserDtos.CreatedUser> createUser(@Valid @RequestBody AdminUserDtos.CreateUserRequest request) {
        return ResponseEntity.ok(userAdminService.create(request));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteUser(@PathVariable UUID id, Authentication authentication) {
        userAdminService.delete(id, authentication.getName());
        return ResponseEntity.noContent().build();
    }

    /** Which integrations the user may see and use. */
    @GetMapping("/{id}/access")
    @PreAuthorize("hasRole('ADMIN')")
    public List<AdminUserDtos.IntegrationAccess> access(@PathVariable UUID id) {
        return userAdminService.access(id);
    }

    @PutMapping("/{id}/access")
    @PreAuthorize("hasRole('ADMIN')")
    public List<AdminUserDtos.IntegrationAccess> updateAccess(@PathVariable UUID id,
                                                              @Valid @RequestBody AdminUserDtos.AccessUpdateRequest request) {
        return userAdminService.updateAccess(id, request.access());
    }
}
