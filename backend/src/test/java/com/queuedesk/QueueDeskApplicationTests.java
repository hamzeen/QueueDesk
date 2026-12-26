package com.queuedesk;

import static org.assertj.core.api.Assertions.assertThat;

import com.queuedesk.health.HealthResponse;
import com.queuedesk.health.HealthService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class QueueDeskApplicationTests {

    @Test
    void reportsUpWhenDatabaseQuerySucceeds() {
        JdbcTemplate jdbcTemplate = org.mockito.Mockito.mock(JdbcTemplate.class);
        org.mockito.Mockito.when(jdbcTemplate.queryForObject("SELECT 1", Integer.class)).thenReturn(1);

        HealthResponse response = new HealthService(jdbcTemplate).getHealth();

        assertThat(response.status()).isEqualTo("UP");
        assertThat(response.database()).isEqualTo("UP");
    }

    @Test
    void reportsDownWithoutDatabaseDetailsWhenQueryFails() {
        JdbcTemplate jdbcTemplate = org.mockito.Mockito.mock(JdbcTemplate.class);
        org.mockito.Mockito.when(jdbcTemplate.queryForObject("SELECT 1", Integer.class))
                .thenThrow(new RuntimeException("postgres://secret@host/db"));

        HealthResponse response = new HealthService(jdbcTemplate).getHealth();

        assertThat(response.status()).isEqualTo("DOWN");
        assertThat(response.database()).isEqualTo("DOWN");
        assertThat(response.toString()).doesNotContain("postgres", "secret", "host");
    }
}
