package com.queuedesk.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;

@Configuration
@EnableWebSecurity
public class SecurityConfig {
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
            .csrf(csrf -> csrf.csrfTokenRepository(CookieCsrfTokenRepository.withHttpOnlyFalse()))
            .authorizeHttpRequests(authorize -> authorize
                .requestMatchers("/api/health", "/api/queue/**", "/api/tickets", "/api/auth/csrf", "/api/auth/admin/login", "/api/auth/operator/login", "/api/auth/session").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/counters/**").hasAnyRole("OPERATOR", "ADMIN")
                .requestMatchers(HttpMethod.POST, "/api/counters/**").hasAnyRole("OPERATOR", "ADMIN")
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers("/api/auth/logout").authenticated()
                .requestMatchers("/", "/kiosk", "/counter/**", "/display/**", "/admin", "/index.html", "/main*.js", "/styles*.css", "/favicon.ico").permitAll()
                .anyRequest().permitAll())
            .sessionManagement(session -> session.maximumSessions(1));
        return http.build();
    }
}
