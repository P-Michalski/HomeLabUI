package com.example.backend.api.controller;

import com.example.backend.application.dto.capacity.CapacityDtos.CapacityReport;
import com.example.backend.application.service.capacity.CapacityService;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Capacity planning: how full each storage of the user's integrations is and when it will be full. */
@RestController
@RequestMapping("/api/capacity")
@RequiredArgsConstructor
public class CapacityController {
    private final CapacityService capacityService;

    @GetMapping
    public CapacityReport capacity() {
        return capacityService.report((User) SecurityContextHolder.getContext().getAuthentication().getPrincipal());
    }
}
