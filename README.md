# VoiceSnap: Audio to Text Transcriber
Stack: React (Vite), Java 17, Spring Boot 3, Spring Security (JWT), JPA, MySQL.

## Run it
Needs JDK 17+, Maven, Node 18+, MySQL 8, and Chrome or Edge.
1. Create a Gmail App Password (Google account, 2-Step Verification, App passwords).
2. Set environment variables: DB_PASSWORD, MAIL_USERNAME, MAIL_PASSWORD, JWT_SECRET (32+ random characters). DB_USER is optional (default root).
3. Backend: `cd backend && mvn spring-boot:run` (port 8080)
4. Frontend: `cd frontend && npm install && npm run dev` (open http://localhost:5173)

## API
| Method | Path | Purpose |
|---|---|---|
| POST | /api/auth/register | Create account, email OTP |
| POST | /api/auth/verify | Verify OTP, returns JWT |
| POST | /api/auth/login | Returns JWT |
| GET, POST | /api/documents | List/search (?q=), create |
| PUT, DELETE | /api/documents/{id} | Update, delete (owner only) |

## Before going public
Host behind HTTPS (the microphone requires it outside localhost), proxy /api to the backend, and add rate limiting on /api/auth.
