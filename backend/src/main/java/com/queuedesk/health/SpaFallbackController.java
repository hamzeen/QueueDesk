package com.queuedesk.health;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

@Controller
public class SpaFallbackController {
    @GetMapping({"/kiosk", "/counter/{id}", "/display/{id}", "/admin"})
    public String forwardSpaRoute() {
        return "forward:/index.html";
    }
}
