package com.example.backend.domain.checkin;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface CheckInStateRepository extends JpaRepository<CheckInState, UUID> {
}
