package com.voicesnap;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.security.Principal;
import java.time.Instant;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/documents")
class DocumentController {
    record Body(@NotBlank @Size(max = 200) String title, @NotBlank String content) {}
    private final DocumentRepo docs;
    DocumentController(DocumentRepo d) { docs = d; }

    @GetMapping
    List<Document> list(Principal p, @RequestParam(defaultValue = "") String q) {
        return docs.findByOwnerAndTitleContainingIgnoreCaseOrderByUpdatedAtDesc(p.getName(), q);
    }
    @PostMapping
    Document create(Principal p, @Valid @RequestBody Body b) {
        Document d = new Document();
        d.owner = p.getName();
        return save(d, b);
    }
    @PutMapping("/{id}")
    Document update(Principal p, @PathVariable Long id, @Valid @RequestBody Body b) { return save(own(p, id), b); }

    @DeleteMapping("/{id}")
    void delete(Principal p, @PathVariable Long id) { docs.delete(own(p, id)); }

    private Document own(Principal p, Long id) {
        return docs.findByIdAndOwner(id, p.getName()).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found"));
    }
    private Document save(Document d, Body b) {
        d.title = b.title(); d.content = b.content(); d.updatedAt = Instant.now();
        return docs.save(d);
    }
}
