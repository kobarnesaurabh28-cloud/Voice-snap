package com.voicesnap;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity @Table(name = "users")
class User {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(unique = true, nullable = false) String email;
    String name, password, otpHash;
    boolean verified;
    Instant otpExpires, otpSent;
    int otpAttempts;
}

@Entity @Table(name = "documents")
class Document {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    String owner;
    public String title;
    @Column(columnDefinition = "LONGTEXT") public String content;
    public Instant updatedAt;
}

interface UserRepo extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
}

interface DocumentRepo extends JpaRepository<Document, Long> {
    List<Document> findByOwnerAndTitleContainingIgnoreCaseOrderByUpdatedAtDesc(String owner, String title);
    Optional<Document> findByIdAndOwner(Long id, String owner);
}
