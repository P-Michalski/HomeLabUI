package com.example.backend.domain.integrations.permissions;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface IntegrationPermissionRepository extends JpaRepository<IntegrationPermission, UUID> {
    Optional<IntegrationPermission> findByUserIdAndIntegrationId(UUID userId, UUID integrationId);

    List<IntegrationPermission> findAllByUserIdAndCanReadTrue(UUID userId);

    List<IntegrationPermission> findAllByUserId(UUID userId);
}
