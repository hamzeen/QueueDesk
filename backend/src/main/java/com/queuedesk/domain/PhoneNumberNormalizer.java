package com.queuedesk.domain;

public final class PhoneNumberNormalizer {
    private PhoneNumberNormalizer() {}

    public static String normalize(String input) {
        if (input == null) throw new IllegalArgumentException("Mobile number is required");
        String compact = input.replaceAll("[\\s-]", "");
        String local;
        if (compact.matches("^0\\d{9}$")) {
            local = "94" + compact.substring(1);
        } else if (compact.matches("^94\\d{9}$")) {
            local = compact;
        } else if (compact.matches("^\\+94\\d{9}$")) {
            local = compact.substring(1);
        } else {
            throw new IllegalArgumentException("Enter a valid Sri Lankan mobile number");
        }
        if (!local.matches("^947[0-9]{8}$")) {
            throw new IllegalArgumentException("Enter a valid Sri Lankan mobile number");
        }
        return '+' + local;
    }
}
