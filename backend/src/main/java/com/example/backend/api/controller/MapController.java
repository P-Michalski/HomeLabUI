package com.example.backend.api.controller;

import com.example.backend.application.dto.map.HomelabMapDtos.MapGraph;
import com.example.backend.application.service.map.HomelabMapService;
import com.example.backend.domain.user.User;
import lombok.RequiredArgsConstructor;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The homelab map: machines, containers, devices and services of every integration the user may read. */
@RestController
@RequestMapping("/api/map")
@RequiredArgsConstructor
public class MapController {
    private final HomelabMapService mapService;

    /** With fresh=true the integrations are read again, unless they were read in the last few seconds. */
    @GetMapping
    public MapGraph map(@RequestParam(defaultValue = "false") boolean fresh) {
        User user = (User) SecurityContextHolder.getContext().getAuthentication().getPrincipal();
        return mapService.build(user, fresh);
    }
}
