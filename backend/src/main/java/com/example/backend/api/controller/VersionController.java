package com.example.backend.api.controller;

import com.example.backend.application.service.releases.ReleaseService;
import com.example.backend.application.service.releases.ReleaseService.VersionInfo;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Which version of HomeLabUI runs, and whether a newer release is out. For signed-in users. */
@RestController
@RequestMapping("/api/version")
@RequiredArgsConstructor
public class VersionController {
    private final ReleaseService releases;

    @GetMapping
    public VersionInfo version() {
        return releases.info();
    }
}
