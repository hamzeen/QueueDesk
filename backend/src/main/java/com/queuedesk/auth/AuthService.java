package com.queuedesk.auth;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();
    private final String adminHash;
    private final String operatorSecret;

    public AuthService(@Value("${app.admin-password-hash:}") String adminHash,
                       @Value("${app.operator-secret:change-me-dev}") String operatorSecret) {
        this.adminHash = adminHash;
        this.operatorSecret = operatorSecret;
    }

    public boolean matchesAdmin(String password) {
        return password != null && !adminHash.isBlank() && encoder.matches(password, adminHash);
    }

    public boolean matchesOperator(String secret) {
        return secret != null && operatorSecret != null && secret.equals(operatorSecret);
    }
}
