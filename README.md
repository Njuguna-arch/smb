# EduSphere Backend — API & Architecture Documentation

EduSphere is a school management backend built with Node.js, Express 5, and MongoDB (Mongoose). It supports Competency-Based Curriculum (CBC) academic grading, multi-channel parent communication (SMS via Celcom Africa), dynamic exam report card PDF generation, quiz management, video learning resources, and role-based portals for **Students**, **Teachers**, **Admins**, and **SuperAdmins**.

---

## 1. System Architecture & Tech Stack

- **Runtime & Engine:** Node.js (v20+ recommended), ECMAScript Modules (`"type": "module"`)
- **Web Framework:** Express `v5.2.1`
- **Database:** MongoDB Atlas via Mongoose `v9.1.5`
- **Security & Headers:** `helmet`, `cors`, `bcrypt` / `bcryptjs` password hashing
- **Authentication:** JSON Web Tokens (`jsonwebtoken`) with Access & Refresh Token support
- **PDF Generation:** `pdfkit` (server-side vector PDF stream rendering)
- **Data Import / Parser:** `csv-parser`, `xlsx`
- **Media Uploads:** `multer` (local upload staging) & `cloudinary`
- **SMS Gateway:** Celcom Africa REST API integration (`/api/services/sendsms/`)

---

## 2. Directory Structure

```text
EduSphere-backend/
├── src/
│   ├── config/
│   │   └── db.js                   # MongoDB connection logic
│   ├── controllers/
│   │   ├── adminController.js      # Admin dashboards & analytics
│   │   ├── announcementController.js# Announcements & push alerts
│   │   ├── authController.js       # Login, register, token refresh
│   │   ├── debugController.js      # PDF report card generator
│   │   ├── disciplineController.js # Incident logging & tracking
│   │   ├── examController.js       # CBC exams, uploads, rank & PDF
│   │   ├── messageController.js    # SMS & messaging services
│   │   ├── quizController.js       # Quiz assignments & attempts
│   │   ├── studentController.js    # Student profile & progress
│   │   ├── superAdminController.js # Multi-school provisioning
│   │   ├── teacherController.js    # Class teacher management
│   │   ├── userController.js       # User CRUD & role assignments
│   │   └── videoController.js      # Learning video resources
│   ├── middleware/
│   │   ├── authMiddleware.js       # JWT verification & role guards
│   │   └── uploadMiddleware.js     # Multer file upload handling
│   ├── models/
│   │   ├── AnnouncementModel.js    # System notices
│   │   ├── Discipline.js           # Student disciplinary records
│   │   ├── ExamResult.js           # Exam performance, marks, grades
│   │   ├── Quiz.js                 # Quizzes & multiple choice questions
│   │   ├── School.js               # Multi-school tenant records
│   │   ├── SentMessage.js          # SMS delivery logs
│   │   ├── SystemLog.js            # Audit trail
│   │   ├── SystemSetting.js        # Global portal configurations
│   │   ├── User.js                 # Students, teachers, admins
│   │   └── Video.js                # Educational video links/files
│   ├── routes/
│   │   ├── adminRoutes.js
│   │   ├── announcementRoutes.js
│   │   ├── authRoutes.js
│   │   ├── debugRoutes.js
│   │   ├── disciplineRoutes.js
│   │   ├── examRoutes.js
│   │   ├── messageRoutes.js
│   │   ├── quizRoutes.js
│   │   ├── studentRoutes.js
│   │   ├── superAdminRoutes.js
│   │   ├── teacherRoutes.js
│   │   ├── userRoutes.js
│   │   └── videoRoutes.js
│   ├── utils/
│   │   └── celcomSms.js            # Celcom Africa SMS API integration
│   └── server.js                   # Application entry point & route registration
├── uploads/                        # Temporary uploaded files & assets
├── .env.example                    # Sample environment variables
├── package.json
└── README.md
```

---

## 3. Environment Variables Configuration

Create a `.env` file in the root directory:

```env
PORT=5000
MONGO_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/schoolDB?retryWrites=true&w=majority

# JWT Authentication
JWT_SECRET=your_jwt_access_secret_key
JWT_REFRESH_SECRET=your_jwt_refresh_secret_key

# Host & Base URL
BASE_URL=https://smb.onrender.com
VITE_API_URL=https://smb.onrender.com

# Cloudinary (Media Assets)
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret

# Celcom Africa SMS Gateway
CELCOM_API_KEY=your_celcom_api_key
CELCOM_PARTNER_ID=your_partner_id
CELCOM_SHORTCODE=LISKANJOY
CELCOM_BASE_URL=https://isms.celcomafrica.com/api/services/sendsms/
```

---

## 4. Database Models & Schema Highlights

### `User` (`src/models/User.js`)
- **Roles:** `student`, `teacher`, `admin`, `superadmin`
- **Fields:** `name`, `email`, `password` (bcrypt hashed), `role`, `admissionNumber` (unique for students), `grade` (class level e.g. "Grade 7"), `classTeacher` (for teachers), `schoolCode`, `photoUrl`, `gender`, `dateOfBirth`.

### `ExamResult` (`src/models/ExamResult.js`)
- **Fields:**
  - `studentId`: Ref to `User`
  - `admissionNumber`: String (indexed)
  - `examType`: `Opener`, `Mid-Term`, `End-Term`
  - `term`: `Term 1`, `Term 2`, `Term 3`
  - `year`: Number (e.g. `2026`)
  - `className`: String (e.g. `"Grade 7"`)
  - `subjectResults`: Array of `{ subjectName, marks, grade }`
  - `overallGrade`: CBE performance level (`EE1`, `EE2`, `ME1`, `ME2`, `AE1`, `AE2`, `BE1`, `BE2`)
  - `overallComment`: Teacher's appraisal remark
  - `position`: Class position/rank (e.g. `"2 / 23"`)

### CBC Grading Reference

| Marks Range | Level Code | Descriptor | CBC Points |
| :--- | :---: | :--- | :---: |
| 90 – 100% | **EE1** | Exceeding Expectations 1 | 8 |
| 75 – 89%  | **EE2** | Exceeding Expectations 2 | 7 |
| 58 – 74%  | **ME1** | Meeting Expectations 1 | 6 |
| 41 – 57%  | **ME2** | Meeting Expectations 2 | 5 |
| 31 – 40%  | **AE1** | Approaching Expectations 1 | 4 |
| 21 – 30%  | **AE2** | Approaching Expectations 2 | 3 |
| 11 – 20%  | **BE1** | Below Expectations 1 | 2 |
| 0 – 10%   | **BE2** | Below Expectations 2 | 1 |

---

## 5. Key API Endpoints Reference

### Authentication (`/api/auth`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Authenticate user, returns JWT and user role object |
| `POST` | `/api/auth/register` | Register new user (protected by role policy) |
| `POST` | `/api/auth/refresh` | Refresh expired access tokens using refresh token |

### Exams & Report Cards (`/api/exams`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/exams/:admissionNumber` | Fetch student exam history, populates user name & computes class rank |
| `POST` | `/api/exams/student-report` | Generates official PDF report card with `LISKAN JOY ACADEMY` header |
| `GET` | `/api/exams/:adm/:type/:term/:year/pdf` | Direct PDF stream download by admission number & session |
| `POST` | `/api/exams/upload` | Upload exam CSV/Excel spreadsheet (class teacher only) |
| `GET` | `/api/exams/class/performance` | Class subject averages & mean score |
| `GET` | `/api/exams/school/performance` | School-wide performance aggregated by Primary & Junior Secondary |

### Teacher Management (`/api/teacher`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/teacher/performance` | Subject performance breakdown for assigned class |
| `POST` | `/api/teacher/discipline` | Add discipline record for student |
| `GET` | `/api/teacher/:studentId/completed-quizzes` | Fetch quiz submissions by subject |

### Administration & Messaging (`/api/admin`, `/api/admin/messages`)
| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/admin/stats` | Overview of student counts, staff, and classes |
| `POST` | `/api/admin/messages/bulk-sms` | Dispatch bulk SMS to parents via Celcom Africa gateway |
| `GET` | `/api/admin/messages/sent` | Outbox history with SMS delivery receipts |

---

## 6. PDF Report Card Generation Specifications

- **School Header Banner:** Rendered in dark green (`#2e7d32`) with white text displaying **`LISKAN JOY ACADEMY`**.
- **Student Identification:** Resolved dynamically from the `User` document (e.g., `STUDENT: TERRYANN WAMBUI`).
- **Class Ranking:** Dynamically evaluated against peers in the same class stream for the specific exam session (e.g., `Position / Rank: 2 / 23`).
- **Grid Layout:** Full border lines between all columns (`SUBJECT`, `MARKS (%)`, `GRADE`, `RUBRICS / POINTS`), summary total/average row, teacher remark callout, and dual signature lines (Class Teacher & Headteacher).

---

## 7. Running & Testing

```bash
# Install dependencies
npm install

# Start development server with Nodemon
npm run dev

# Start production server
npm start
```
