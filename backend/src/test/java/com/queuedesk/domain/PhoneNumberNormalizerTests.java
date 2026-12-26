package com.queuedesk.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class PhoneNumberNormalizerTests {
    @Test
    void normalizesSriLankanMobileVariants() {
        assertThat(PhoneNumberNormalizer.normalize("077 123-4567")).isEqualTo("+94771234567");
        assertThat(PhoneNumberNormalizer.normalize("+94 77 123 4567")).isEqualTo("+94771234567");
        assertThat(PhoneNumberNormalizer.normalize("94771234567")).isEqualTo("+94771234567");
    }

    @Test
    void rejectsMalformedMobileNumbers() {
        assertThatThrownBy(() -> PhoneNumberNormalizer.normalize("12345"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
