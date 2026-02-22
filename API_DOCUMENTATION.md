# Zehnify Backend API Documentation

This document serves as a comprehensive guide for integrating the Zehnify Backend with front-end applications. It covers authentication, chatting systems, clinical report generation, and background jobs.

## 🚀 Getting Started

### Base URL
All API requests must be prefixed with the base URL:
`http://localhost:3000`

### Authentication Flow
Zehnify uses a double-token JWT authentication system:
1. **Access Token**: Sent in the response body. Must be included in the `Authorization` header as a Bearer token for protected routes.
2. **Refresh Token**: Set as an `HttpOnly`, `Secure` (in production) cookie named `refresh_token`. It is automatically sent by the browser to the `/auth/refresh` endpoint.

---

## 🔐 1. Authentication

### Local Sign Up
Create a new user account.
- **Endpoint:** `POST /auth/local/signup`
- **Body:** `JSON`
  ```json
  {
    "firstName": "John",
    "lastName": "Doe",
    "email": "john.doe@umt.edu.pk",
    "password": "securePassword123",
    "role": "user", 
    "dateOfBirth": "2000-01-01"
  }
  ```
- **Constraints:**
  - `email`: Must end with `@umt.edu.pk`.
  - `password`: Minimum 8 characters.
  - `role`: One of `user`, `doctor`, or `admin`.
  - `dateOfBirth`: ISO Date string.
- **Response:** `201 Created`
  Returns access token and user profile. `refresh_token` is set as an `HttpOnly` cookie.
  ```json
  {
    "access_token": "...",
    "user": {
      "id": "uuid",
      "email": "...",
      "firstName": "...",
      "lastName": "...",
      "role": "..."
    }
  }
  ```

### Local Sign In
Log in with email and password.
- **Endpoint:** `POST /auth/local/signin`
- **Body:** `JSON`
  ```json
  {
    "email": "john.doe@umt.edu.pk",
    "password": "securePassword123"
  }
  ```
- **Response:** `200 OK`
  ```json
  {
    "access_token": "...",
    "user": {
      "id": "uuid",
      "email": "...",
      "firstName": "...",
      "lastName": "...",
      "role": "..."
    }
  }
  ```

### Google Authentication
- **Initiate:** `GET /auth/google` - Redirects to Google login.
- **Callback:** `GET /auth/google/callback` - Handles completion and returns tokens/user data.

### Refresh Tokens
Obtain a new access token using the refresh token stored in cookies.
- **Endpoint:** `POST /auth/refresh`
- **Guards:** Requires valid `refresh_token` cookie.
- **Response:** `200 OK`
  Returns new `access_token`. The `refresh_token` cookie is also updated.
  ```json
  {
    "access_token": "..."
  }
  ```

### Logout
Invalidate the current session and clear cookies.
- **Endpoint:** `POST /auth/logout`
- **Headers:** `Authorization: Bearer <access_token>`
- **Response:** `200 OK`

---

## 💬 2. Chatting System
All chat routes require `Authorization: Bearer <access_token>`.

### Send Message / New Chat
Send a message. If `chatId` is omitted, a new chat session is created.
- **Endpoint:** `POST /chat/message`
- **Body:** `JSON`
  ```json
  {
    "chatId": "uuid-optional",
    "type": 1, 
    "content": "I've been feeling stressed lately."
  }
  ```
- **Chat Types:**
  - `1`: **Therapist / Analysis** - Uses Gemini to analyze behavior and preferences.
  - `2`: **AI Assistant** - General helpful assistant.
  - `3-5`: Generic chat types (reserved).
- **Response:** `201 Created`
  ```json
  {
    "chatId": "uuid",
    "userMessage": { "id": "...", "content": "...", "sender": "user" },
    "aiMessage": { "id": "...", "content": "...", "sender": "ai" }
  }
  ```

### Get Chat History
Retrieve all chats or filter by type.
- **Endpoint:** `GET /chat/history`
- **Query Params:** `type` (optional, e.g., `?type=1`)
- **Response:** `200 OK`
  Returns an array of chat objects with nested `messages`.

---

## 📋 3. Clinical Reports
Requires `Authorization: Bearer <access_token>`.

### Generate Report (Admin/Doctor Only)
Generates a professional clinical summary as JSON based on the chat history of a specific user.
- **Endpoint:** `POST /report/generate`
- **Roles:** `admin`, `doctor`
- **Body:**
  ```json
  {
    "userId": "uuid-of-the-patient"
  }
  ```
- **Response:** `200 OK`
  ```json
  {
    "report": "## Clinical Summary Report\n\n**Patient Profile:** ..."
  }
  ```

### Download PDF Report (Admin/Doctor Only)
Generates and downloads a professionally formatted PDF version of the clinical summary report for a specific user.
- **Endpoint:** `GET /report/download?userId=uuid`
- **Roles:** `admin`, `doctor`
- **Response:** `200 OK` (Content-Type: `application/pdf`)

### 🔄 Report Generation Workflow
To generate a clinical report on the frontend, follow this standard workflow:

1. **Eligibility Check**: 
   - Call `GET /users` (Admin Only).
   - If `user.reportGeneratable` is `true`, the patient has met the minimum threshold of **10 messages** in Type 1 (Therapist) chats.
   - Show the "Generate Report" button only if this flag is true.

2. **Generate Preview (Optional)**:
   - Call `POST /report/generate` with the `userId` in the body.
   - Use the returned JSON `report` string (markdown) to show a preview on the dashboard for review.

3. **Download PDF**:
   - Call `GET /report/download?userId=uuid`.
   - The response is a binary PDF stream. The frontend should handle this as a `blob` and trigger a download.

---

## 🛡️ 4. Admin User Management (Admin Only)
Requires `Authorization: Bearer <access_token>` from a user with the `admin` role.

### Get All Users
Returns a list of all registered users.
- **Endpoint:** `GET /users`
- **Response:** `200 OK`
  ```json
  [
    {
      "id": "uuid",
      "email": "...",
      "role": "...",
      "firstName": "...",
      "lastName": "...",
      "reportGeneratable": true
    },
    ...
  ]
  ```

### Update User
Update any field of a user by their ID.
- **Endpoint:** `PATCH /users/:id`
- **Body:** `JSON` (Partial User object)
  ```json
  {
    "role": "doctor",
    "firstName": "Updated Name"
  }
  ```
- **Response:** `200 OK`

---

## 📧 5. Background Jobs (Internal/Admin)

### Send Email Job
Queue an email to be sent via BullMQ.
- **Endpoint:** `POST /jobs/email`
- **Body:**
  ```json
  {
    "to": "recipient@example.com",
    "subject": "Hello",
    "body": "Welcome to Zehnify"
  }
  ```

---

## 🛠️ 6. Utility / Health
- **GET `/`**: Returns a simple hello message.
- **GET `/redis-test`**: Verifies Redis connectivity.

