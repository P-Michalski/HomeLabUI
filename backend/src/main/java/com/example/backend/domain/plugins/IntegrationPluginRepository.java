package com.example.backend.domain.plugins;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface IntegrationPluginRepository extends JpaRepository<IntegrationPlugin, String> {
}
