package com.example.backend.application.dto.user.mfa;

import java.util.List;

/** New backup codes. They are shown only once, because the server keeps just their hashes. */
public record BackupCodesResponse(List<String> codes) {
}
