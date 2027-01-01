# Zehnify backend

The API behind [Zehnify](https://zehnify-frontend.vercel.app), a mental wellness app where an AI runs the chats and a doctor decides what happens next. It was the final year project of a team at UMT, Lahore, led by [Muhammad Ahmad](https://ahmad-portfolio-dev.netlify.app).

## How treatment works

1. The patient has an intake chat with the AI, 15 messages long.
2. A doctor reads it and generates a first clinical report.
3. The doctor assigns one to five guided sessions based on cognitive behavioural therapy, such as mood awareness or coping with stress.
4. The patient works through them in order, 20 messages each. The next one unlocks when the last is finished.
5. The doctor generates a final report. Both reports download as PDFs.

```mermaid
flowchart LR
  app[React app] -->|JWT| api[NestJS API]
  api --> db[(PostgreSQL)]
  api --> gemini[Gemini]
  api --> mood[Emotion model on Hugging Face]
  api --> queue[BullMQ on Redis]
  queue --> mail[Email over SMTP]
```

## What it does

- **Accounts:** email and password or Google sign-in, for UMT addresses only. There are three roles: patient, doctor and admin.
- **Chat:** six session types, each with its own prompt and message limit. The prompts tell the AI not to diagnose or give medication advice, and to share helpline numbers if someone mentions self-harm.
- **Mood:** reads the emotion in a camera frame during a chat and gives doctors a summary for each patient.
- **Reports:** Gemini writes them from the patient's chats, and PDFKit turns them into PDFs.
- **Journal, articles and notifications:** patients keep notes, doctors publish articles, and doctors can message their patients.
- **AI costs:** tokens and cost are recorded for each user.

## Built with

NestJS 11, TypeScript, PostgreSQL with TypeORM, Redis, BullMQ, Gemini, Passport, PDFKit and Nodemailer.

## Run it locally

You need Node.js, Redis, and a PostgreSQL database that accepts TLS connections.

```bash
git clone https://github.com/ahmadmalik0301/zehnify-backend.git
cd zehnify-backend
npm install
cp .env.example .env
```

1. Fill in `.env`. The API won't start without the `DB_*` values, `REDIS_URL`, `AT_SECRET` and the Google sign-in keys. Chat needs `GEMINI_API_KEY`, and email needs the `MAIL_*` values.
2. Replace `ca.pem` with the CA certificate of your own database. The API checks it on every connection.
3. Start it:

```bash
npm run start:dev
```

It listens on `http://localhost:3000` and creates its tables the first time it runs.

```bash
npm test        # unit tests
npm run build   # production build, then npm run start:prod
```

## Find your way around

| Folder | What is in it |
|---|---|
| `src/auth` | Sign-up, sign-in, Google, JWT |
| `src/chat` | Sessions, limits and the prompt for each type |
| `src/treatment` | Treatment plans, assigned sessions, the doctor's routes |
| `src/report` | Clinical reports and PDFs |
| `src/mood` | Emotion snapshots and summaries |
| `src/ai` | The Gemini client and usage tracking |
| `src/job` | The email queue and its worker |

More detail:

- [API_DOCUMENTATION.md](./API_DOCUMENTATION.md): the endpoints, with example requests
- [TREATMENT_FLOW.md](./TREATMENT_FLOW.md): the patient and doctor journey, and the states a plan goes through
- [algo.md](./algo.md): how each part works, in pseudocode

Zehnify is a student project. It doesn't replace a doctor or an emergency service.
