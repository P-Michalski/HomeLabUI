package com.example.backend.domain.checkin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface CheckInCompanionRepository extends JpaRepository<CheckInCompanion, UUID> {
}
