package com.example.backend.domain.integrations.integration;

public enum IntegrationAuthType {
    NONE,                   // Brak autoryzacji
    BASIC,                  // username + password
    BEARER_TOKEN,           // Typowy token Bearer
    CUSTOM_HEADER,          // Klucz API w dowolnym nagłówku (np. X-Api-Key)
    QUERY_PARAM,            // Klucz API doklejany do URL (np. ?apikey=...)
    PROXMOX_API_TOKEN,      // Token ID jako username, secret jako password
    SESSION_COOKIE_FLOW,    // Wymaga logowania i ciastka - delegowane do specjalnych adapterów
    WEBSOCKET_AUTH,         // Zarezerwowane dla WebSocket
    CLIENT_CERTIFICATE      // TLS z certyfikatem klienta (CA, certyfikat i klucz w PEM), np. Docker Engine API
}
