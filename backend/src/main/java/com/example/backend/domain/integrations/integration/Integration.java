package com.example.backend.domain.integrations.integration;

import com.example.backend.infrastructure.security.encryption.AttributeEncryptor;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.annotations.UpdateTimestamp;
import org.hibernate.type.SqlTypes;

import java.time.ZonedDateTime;
import java.util.Map;
import java.util.UUID;

@Entity
@Table(name = "integrations")
@Getter
@Setter
@Builder
@AllArgsConstructor
@NoArgsConstructor
public class Integration {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, length = 100)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private IntegrationType type;

    @Column(nullable = false, length = 255)
    private String url;

    @Enumerated(EnumType.STRING)
    @Column(name = "auth_type", nullable = false, length = 50)
    private IntegrationAuthType authType;

    // To pole zawiera zaszyfrowany JSON z poświadczeniami
    // Przykład odszyfrowanego JSON: {"username": "admin", "password": "123"}
    // albo: {"token": "abcde"}
    // albo: {"headerName": "X-API-Key", "token": "abcde"}
    @Convert(converter = AttributeEncryptor.class)
    // TEXT: client certificates and keys (PEM) do not fit in a short column once encrypted.
    @Column(name = "auth_credentials", columnDefinition = "TEXT")
    private String authCredentials;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> settings;

    @Builder.Default
    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    @CreationTimestamp
    @Column(name = "created_at", updatable = false)
    private ZonedDateTime createdAt;

    @UpdateTimestamp
    @Column(name = "updated_at")
    private ZonedDateTime updatedAt;
}
