package com.example.backend.application.dto.checkin;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/** A check-in for today in the user's own calendar, which can be a day ahead of or behind the server's. */
public record CheckInRequest(@NotNull LocalDate today) {
}
