package com.voicesnap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.SecureRandom;
import java.time.*;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/auth")
class AuthController {
    record Register(@NotBlank String name, @Email @NotBlank String email, @Size(min = 8, max = 64) String password) {}
    record Verify(@NotBlank String email, @NotBlank String otp) {}
    record Login(@NotBlank String email, @NotBlank String password) {}

    private final UserRepo users;
    private final BCryptPasswordEncoder encoder;
    private final JavaMailSender mail;
    private final JwtEncoder jwt;

    AuthController(UserRepo u, BCryptPasswordEncoder e, JavaMailSender m, JwtEncoder j) {
        users = u; encoder = e; mail = m; jwt = j;
    }

    private ResponseStatusException bad(String msg) { return new ResponseStatusException(HttpStatus.BAD_REQUEST, msg); }

    // Registering again with an unverified email sends a fresh OTP
    @PostMapping("/register")
    Map<String, String> register(@Valid @RequestBody Register r) {
        String email = r.email().trim().toLowerCase();
        User u = users.findByEmail(email).orElseGet(User::new);
        if (u.verified) throw bad("This email is already registered. Log in instead.");
        if (u.otpSent != null && u.otpSent.plusSeconds(60).isAfter(Instant.now())) throw bad("Wait a minute before asking for a new code.");
        String otp = String.format("%06d", new SecureRandom().nextInt(1_000_000));
        u.email = email; u.name = r.name();
        u.password = encoder.encode(r.password());
        u.otpHash = encoder.encode(otp);
        u.otpSent = Instant.now();
        u.otpExpires = Instant.now().plus(Duration.ofMinutes(10));
        u.otpAttempts = 0;
        var msg = new SimpleMailMessage();
        msg.setTo(email);
        msg.setSubject("Your VoiceSnap code");
        msg.setText("Your verification code is " + otp + ". It expires in 10 minutes.");
        mail.send(msg);
        users.save(u);
        return Map.of("message", "Code sent to " + email);
    }

    @PostMapping("/verify")
    Map<String, String> verify(@Valid @RequestBody Verify r) {
        User u = users.findByEmail(r.email().trim().toLowerCase()).orElseThrow(() -> bad("Invalid code."));
        if (u.verified || u.otpExpires.isBefore(Instant.now()) || u.otpAttempts >= 5) throw bad("Code expired. Register again to get a new one.");
        if (!encoder.matches(r.otp(), u.otpHash)) {
            u.otpAttempts++; users.save(u);
            throw bad("Invalid code.");
        }
        u.verified = true; u.otpHash = null; users.save(u);
        return token(u);
    }

    @PostMapping("/login")
    Map<String, String> login(@Valid @RequestBody Login r) {
        User u = users.findByEmail(r.email().trim().toLowerCase())
            .filter(x -> x.verified && encoder.matches(r.password(), x.password))
            .orElseThrow(() -> bad("Wrong email or password, or the email is not verified."));
        return token(u);
    }

    private Map<String, String> token(User u) {
        var claims = JwtClaimsSet.builder().subject(u.email).expiresAt(Instant.now().plus(Duration.ofHours(12))).build();
        var header = JwsHeader.with(MacAlgorithm.HS256).build();
        return Map.of("token", jwt.encode(JwtEncoderParameters.from(header, claims)).getTokenValue(), "name", u.name);
    }
}
