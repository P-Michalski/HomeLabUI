package com.example.backend.application.dto.checkin;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Unlocks the user has now seen on the unlock screen. */
public record SeenRequest(@NotNull @Size(max = 200) List<String> ids) {
}
