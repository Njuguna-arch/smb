import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";

const outputPath = "C:\\Users\\pc owner\\Documents\\EduSphere_System_Documentation.pdf";

const doc = new PDFDocument({
  size: "A4",
  margins: { top: 50, bottom: 50, left: 50, right: 50 },
  bufferPages: true,
});

const writeStream = fs.createWriteStream(outputPath);
doc.pipe(writeStream);

const primary = "#2e7d32";
const primaryLight = "#e8f5e9";
const dark = "#1f2937";
const gray = "#4b5563";
const lightGray = "#f3f4f6";
const borderColor = "#d1d5db";
const accent = "#15803d";

function addHeaderBanner(title, subtitle) {
  doc.rect(50, 45, 495, 45).fill(primary);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(16).text(title, 60, 55);
  doc.font("Helvetica").fontSize(10).text(subtitle, 60, 74);
  doc.moveDown(2);
  doc.y = 105;
}

function addSectionTitle(title) {
  doc.moveDown(0.8);
  const currentY = doc.y;
  if (currentY > 700) {
    doc.addPage();
  }
  doc.rect(50, doc.y, 495, 24).fill(primaryLight);
  doc.fillColor(primary).font("Helvetica-Bold").fontSize(13).text(title, 58, doc.y + 5);
  doc.moveDown(0.8);
  doc.fillColor(dark);
}

function addSubTitle(title) {
  if (doc.y > 720) doc.addPage();
  doc.moveDown(0.5);
  doc.fillColor(primary).font("Helvetica-Bold").fontSize(11).text(title);
  doc.fillColor(dark);
  doc.moveDown(0.3);
}

function addParagraph(text) {
  if (doc.y > 730) doc.addPage();
  doc.fillColor(dark).font("Helvetica").fontSize(9.5).text(text, {
    lineGap: 3,
    align: "justify",
  });
  doc.moveDown(0.4);
}

function addBullet(bulletText) {
  if (doc.y > 735) doc.addPage();
  doc.fillColor(primary).font("Helvetica-Bold").fontSize(9.5).text("• ", { continued: true });
  doc.fillColor(dark).font("Helvetica").text(bulletText, { lineGap: 2.5 });
  doc.moveDown(0.2);
}

function addCodeBlock(code) {
  if (doc.y > 680) doc.addPage();
  const startY = doc.y;
  const lines = code.split("\n");
  const blockHeight = lines.length * 12 + 14;
  doc.rect(50, startY, 495, blockHeight).fillAndStroke(lightGray, borderColor);
  doc.fillColor("#111827").font("Courier").fontSize(8);
  lines.forEach((line, index) => {
    doc.text(line, 60, startY + 8 + index * 12);
  });
  doc.y = startY + blockHeight + 8;
  doc.font("Helvetica").fontSize(9.5);
}

function addTable(headers, rows, colWidths) {
  if (doc.y > 670) doc.addPage();
  const startX = 50;
  let currentY = doc.y;
  const rowHeight = 20;

  // Header row
  doc.rect(startX, currentY, 495, rowHeight).fill(primary);
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(8.5);
  let curX = startX;
  headers.forEach((h, i) => {
    doc.text(h, curX + 4, currentY + 5, { width: colWidths[i] - 8, align: "left" });
    curX += colWidths[i];
  });
  currentY += rowHeight;

  // Data rows
  rows.forEach((row, rIdx) => {
    if (currentY > 740) {
      doc.addPage();
      currentY = 60;
    }
    const bg = rIdx % 2 === 0 ? "#ffffff" : "#f9fafb";
    doc.rect(startX, currentY, 495, rowHeight).fillAndStroke(bg, borderColor);
    doc.fillColor(dark).font("Helvetica").fontSize(8);
    curX = startX;
    row.forEach((cell, cIdx) => {
      doc.text(String(cell), curX + 4, currentY + 5, { width: colWidths[cIdx] - 8, align: "left" });
      curX += colWidths[cIdx];
    });
    currentY += rowHeight;
  });

  doc.y = currentY + 10;
}

// ==========================================
// 1. COVER PAGE
// ==========================================
doc.rect(50, 50, 495, 742).fillAndStroke("#ffffff", primary);
doc.rect(50, 50, 495, 140).fill(primary);

doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(26).text("EDUSPHERE", 70, 80);
doc.fontSize(16).text("LISKAN JOY ACADEMY", 70, 115);
doc.font("Helvetica").fontSize(11).text("Complete Comprehensive System Documentation (Frontend & Backend)", 70, 142);

doc.fillColor(dark).font("Helvetica-Bold").fontSize(14).text("System Architecture, APIs & Technical Reference", 70, 230);
doc.moveDown(0.5);

doc.font("Helvetica").fontSize(10).fillColor(gray).text(
  "This document serves as the official technical manual for the EduSphere School Management System deployed for Liskan Joy Academy. It details the complete backend server architecture, REST API routes, MongoDB schema models, dynamic PDF generation engine, Celcom Africa SMS gateway, as well as the React 19 single-page frontend portal architecture, role-based route security, and user workflows.",
  70,
  doc.y,
  { width: 450, lineGap: 4 }
);

doc.y = 350;
doc.rect(70, doc.y, 455, 180).fillAndStroke(primaryLight, "#a7f3d0");
doc.fillColor(primary).font("Helvetica-Bold").fontSize(12).text("Executive Summary & Core Highlights", 85, doc.y + 15);
doc.fillColor(dark).font("Helvetica").fontSize(9).text(
  "• CBC Standard Performance: Native Kenya CBC evaluation (EE1 to BE2) with automatic points, subject aggregation, and class ranking.\n" +
  "• Official Exam Softcopies: High-fidelity PDF report card generation with LISKAN JOY ACADEMY branding, student name resolution, and position formatting.\n" +
  "• Role-Based Multi-Portal UI: Dedicated portals for Students, Teachers, School Administrators, and SuperAdmins.\n" +
  "• SMS Integration: Automated bulk SMS and critical parent notices through the Celcom Africa SMS API (Sender ID: LISKANJOY).\n" +
  "• Resilience: Four-tier exam PDF download pipeline guaranteeing offline, direct stream, and fallback browser printing.",
  85,
  doc.y + 35,
  { width: 425, lineGap: 4 }
);

doc.y = 580;
doc.fillColor(gray).font("Helvetica").fontSize(9);
doc.text("System Version: 2.0.0 Production Release", 70, 600);
doc.text("Deployment Host: Vercel (Frontend) & Render (Backend)", 70, 616);
doc.text("Database: MongoDB Atlas (Managed Cluster)", 70, 632);
doc.text("Generated: October 2026", 70, 648);
doc.text("Target Institution: Liskan Joy Academy, Githunguri", 70, 664);

// ==========================================
// 2. TABLE OF CONTENTS & SYSTEM ARCHITECTURE
// ==========================================
doc.addPage();
addHeaderBanner("1. Architecture Overview", "System Topology & High-Level Components");

addParagraph(
  "EduSphere operates on a modern, decoupled client-server architecture. The frontend application is built using React 19, Vite, and Material-UI, deployed as a Single Page Application (SPA). The backend server runs on Express 5 with Node.js in ECMAScript Modules (ESM) mode, backed by a cloud-hosted MongoDB Atlas cluster. External integrations include Cloudinary for asset storage and Celcom Africa for carrier SMS messaging."
);

addSubTitle("Technology Stack Matrix");
addTable(
  ["Component Layer", "Technology", "Version", "Key Responsibility"],
  [
    ["Frontend SPA", "React, React Router", "19.2.0, 7.13.0", "Role-based portals, charts, exam results"],
    ["Build Tool", "Vite (Rolldown)", "7.2.5", "Fast HMR, production asset bundling"],
    ["UI Library", "MUI, Emotion, Recharts", "7.3.7, 3.7.0", "Design system, responsive layouts, graphs"],
    ["Backend Runtime", "Node.js (ESM)", "v20+ / v22", "API server, business logic & computation"],
    ["Web Framework", "Express", "5.2.1", "Routing, CORS, middleware, REST endpoints"],
    ["Database", "MongoDB Atlas / Mongoose", "9.1.5", "Document schemas, indexing, aggregations"],
    ["PDF Engine", "PDFKit (Backend) & jsPDF", "0.17.2, 4.2.1", "Vector PDF report cards & softcopies"],
    ["SMS Gateway", "Celcom Africa API", "REST API", "Bulk notices, admission alerts, SMS outbox"],
    ["Authentication", "JWT, bcryptjs", "9.0.3, 3.0.3", "Stateless access/refresh token security"]
  ],
  [95, 125, 80, 195]
);

addSubTitle("System Component Topology");
addBullet("Client Layer: Browser runs React 19 SPA. All API calls pass through an Axios interceptor injecting the JWT bearer token.");
addBullet("API Gateway / Middleware: Express 5 parses JSON/multipart payloads, enforces CORS whitelisting (Liskan Academy & local dev), and validates JWT roles.");
addBullet("Business Logic Layer: Specialized controllers process exam CSV uploads, evaluate CBC grade points, compute class rankings, and orchestrate bulk SMS.");
addBullet("Persistence Layer: Mongoose models handle structured document storage with unique sparse indexes on student admission numbers.");

// ==========================================
// 3. BACKEND ARCHITECTURE & DATA MODELS
// ==========================================
doc.addPage();
addHeaderBanner("2. Backend Data Models", "Mongoose Schemas & Database Entities");

addParagraph(
  "The backend organizes its domain data into cleanly normalized Mongoose models inside src/models/. Every collection is indexed to support fast lookup by admissionNumber, className, and exam session."
);

addSubTitle("1. User Model (src/models/User.js)");
addParagraph(
  "Stores credentials and biographical records for all four actor personas. Key fields include:"
);
addBullet("name (String): Full student, teacher, or administrator name.");
addBullet("admissionNumber (String): Unique identifier for students (e.g., 'LA057'). Indexed and sparse.");
addBullet("email (String): Unique lowercase email address used for login.");
addBullet("password (String): Salted and hashed password using bcrypt (cost factor 10).");
addBullet("role (String): Enum of ['student', 'teacher', 'admin', 'superadmin'].");
addBullet("grade (String): Class level assigned to the student (e.g., 'Grade 7', 'PP1', 'Grade 9').");
addBullet("classTeacher (String): Grade level assigned to a teacher as class master.");
addBullet("photoUrl (String): Filename or remote URI of the user avatar.");

addSubTitle("2. ExamResult Model (src/models/ExamResult.js)");
addParagraph(
  "Encapsulates academic assessment results for a specific term and exam cycle:"
);
addBullet("studentId (ObjectId): Reference to User collection.");
addBullet("admissionNumber (String): Student admission number (indexed for fast queries).");
addBullet("className (String): Class/Grade stream at time of exam (e.g., 'Grade 7').");
addBullet("examType (String): Enum of ['Opener', 'Mid-Term', 'End-Term'].");
addBullet("term (String): Enum of ['Term 1', 'Term 2', 'Term 3'].");
addBullet("year (Number): Academic year (e.g., 2026).");
addBullet("subjectResults (Array): Array of { subjectName, marks, grade } objects.");
addBullet("overallGrade (String): Calculated CBC grade level (e.g., 'EE2', 'ME1').");
addBullet("overallComment (String): Qualitative remark from the teacher.");
addBullet("position (String): Computed class position (e.g., '2 / 23').");

addSubTitle("3. CBC Grading Scale & Point Mapping");
addTable(
  ["Marks Range", "CBC Grade", "Descriptor", "Points", "Performance Status"],
  [
    ["90% – 100%", "EE1", "Exceeding Expectations 1", "8", "Distinction"],
    ["75% – 89%", "EE2", "Exceeding Expectations 2", "7", "High Merit"],
    ["58% – 74%", "ME1", "Meeting Expectations 1", "6", "Merit / Above Average"],
    ["41% – 57%", "ME2", "Meeting Expectations 2", "5", "Satisfactory Average"],
    ["31% – 40%", "AE1", "Approaching Expectations 1", "4", "Foundational"],
    ["21% – 30%", "AE2", "Approaching Expectations 2", "3", "Needs Improvement"],
    ["11% – 20%", "BE1", "Below Expectations 1", "2", "Below Average"],
    ["0% – 10%", "BE2", "Below Expectations 2", "1", "Critical Intervention"]
  ],
  [85, 65, 145, 55, 145]
);

// ==========================================
// 4. REST API SPECIFICATION
// ==========================================
doc.addPage();
addHeaderBanner("3. REST API Specification", "Core Endpoints, Request Formats & Responses");

addSubTitle("Authentication Endpoints (/api/auth)");
addTable(
  ["Method", "Endpoint", "Access", "Description & Payload"],
  [
    ["POST", "/api/auth/login", "Public", "Authenticates credentials. Body: { email, password }. Returns JWT token & user profile."],
    ["POST", "/api/auth/register", "Admin", "Registers student/teacher. Body: { name, email, password, role, grade, ... }."],
    ["POST", "/api/auth/refresh", "Public", "Exchanges refresh token for new access token. Body: { refreshToken }."]
  ],
  [55, 130, 65, 245]
);

addSubTitle("Exam & Report Card Endpoints (/api/exams)");
addTable(
  ["Method", "Endpoint", "Access", "Description & Payload"],
  [
    ["GET", "/api/exams/:admNo", "Student/Teacher", "Fetches student exam history. Populates student name and computes class rank."],
    ["POST", "/api/exams/student-report", "Public/Auth", "Generates official PDF report card with LISKAN JOY ACADEMY banner, name & rank."],
    ["GET", "/api/exams/:adm/:type/:t/:y/pdf", "Student/Teacher", "Direct PDF stream download by admission number, exam type, term, and year."],
    ["POST", "/api/exams/upload", "Teacher", "Uploads student mark sheet (CSV/Excel). Computes CBC grades automatically."],
    ["GET", "/api/exams/class/performance", "Teacher/Admin", "Returns subject averages, class total marks, and mean score for selected session."],
    ["GET", "/api/exams/school/performance", "Admin", "Returns school-wide performance aggregates split by Primary and Junior Secondary."]
  ],
  [55, 145, 80, 215]
);

addSubTitle("Messaging & Communications (/api/admin/messages, /api/messages)");
addTable(
  ["Method", "Endpoint", "Access", "Description & Payload"],
  [
    ["POST", "/api/admin/messages/bulk-sms", "Admin", "Sends SMS announcements via Celcom Africa. Body: { recipients, message }."],
    ["GET", "/api/admin/messages/sent", "Admin", "Returns historical SMS outbox logs with recipient counts and delivery statuses."]
  ],
  [55, 160, 65, 215]
);

addSubTitle("Sample Payload: Student Report PDF Generation");
addCodeBlock(
`POST /api/exams/student-report
Content-Type: application/json

{
  "name": "Terryann Wambui",
  "admission": "LA057",
  "examType": "End-Term Term 2 2026",
  "grade": "EE2",
  "position": "2 / 23",
  "schoolName": "LISKAN JOY ACADEMY",
  "subjects": [
    { "name": "Mathematics", "marks": 85, "grade": "EE2", "points": 7 },
    { "name": "English", "marks": 82, "grade": "EE2", "points": 7 }
  ],
  "comment": "Outstanding consistency. Well done."
}`
);

// ==========================================
// 5. PDF ENGINE & CLASS RANK CALCULATION
// ==========================================
doc.addPage();
addHeaderBanner("4. PDF Engine & Rank Logic", "Dynamic PDFKit Rendering & Performance Algorithms");

addSubTitle("Class Position / Rank Calculation Algorithm");
addParagraph(
  "In CBC academic assessment, students in the same class stream are ranked by total marks earned across all tested subjects for the specific exam session. The algorithm executes dynamically on each query:"
);

addCodeBlock(
`// Class Ranking Algorithm (src/controllers/examController.js)
const classExams = await ExamResult.find({
  className: new RegExp('^' + exam.className.trim() + '$', 'i'),
  examType: new RegExp('^' + exam.examType.trim() + '$', 'i'),
  term: new RegExp('^' + exam.term.trim() + '$', 'i'),
  year: Number(exam.year),
}).lean();

const getScore = (e) =>
  (e.subjectResults || []).reduce((sum, s) => sum + (Number(s.marks) || 0), 0);

const targetScore = getScore(exam);
// Standard competition ranking (1224)
const rank = classExams.filter((e) => getScore(e) > targetScore).length + 1;
const positionString = \`\${rank} / \${classExams.length}\`; // e.g. "2 / 23"`
);

addSubTitle("PDF Layout & Typography Standards");
addBullet("Dimensions & Margins: Standard A4 page (595.28 x 841.89 pt) with 40 pt outer boundary margins.");
addBullet("Header Banner: Primary school green rectangle (#2e7d32, 515 x 70 pt). Renders 'LISKAN JOY ACADEMY' in 18 pt bold white, student name in 13 pt, and 'OFFICIAL STUDENT EXAM REPORT CARD' in 9.5 pt.");
addBullet("Student Info Card: 515 x 75 pt rounded card. Displays Student Name, Admission No, and Exam Period on the left; Overall Grade, Position / Rank (e.g. '2 / 23'), and Date Issued on the right.");
addBullet("Results Table: Solid green table header, alternating row background colors (#ffffff and #f4f6f8), with continuous vertical dividers across Subject, Marks, Grade, and Rubrics/Points columns.");
addBullet("Summary & Remarks: Average marks, overall grade, class teacher remark box (#f1f8e9), and dual signature approval lines for Class Teacher and Headteacher.");

// ==========================================
// 6. FRONTEND PORTAL ARCHITECTURE
// ==========================================
doc.addPage();
addHeaderBanner("5. Frontend Architecture", "React 19 Single Page Application & Role Portals");

addParagraph(
  "EduSphere Frontend is structured into modular layouts, pages, components, and service modules. The entry point App.jsx maps routes wrapped inside ProtectedRoute guards."
);

addSubTitle("Portal Breakdown by Role");
addTable(
  ["Portal", "Layout Shell", "Routes Prefix", "Features & Pages"],
  [
    ["Student", "StudentLayout.jsx", "/student/*", "Profile & motto marquee, CBC Exam Results, Softcopy PDF download, interactive quizzes, video tutorials, announcements."],
    ["Teacher", "TeacherLayout.jsx", "/teacher/*", "Class performance analytics, CSV mark sheet uploader, quiz creator, student quiz submissions, discipline comments."],
    ["Admin", "AdminLayout.jsx", "/admin/*", "School performance dashboards, user management CRUD (students & teachers), bulk SMS dispatcher, sentbox logs."],
    ["SuperAdmin", "SuperAdminLayout.jsx", "/superadmin/*", "Multi-school onboarding, admin user provisioning, platform activity logs, system configuration."]
  ],
  [75, 115, 85, 220]
);

addSubTitle("Four-Tier Exam PDF Softcopy Engine (src/pages/StudentExamResults.jsx)");
addParagraph(
  "To ensure that students and parents can always obtain their official report card without being stopped by transient network or server errors, a 4-tier download pipeline is built into handleDownloadPDF:"
);
addBullet("Tier 1: POST /api/exams/student-report (Server PDFKit). Streams a high-fidelity vector PDF with official school banner, student name, and class rank.");
addBullet("Tier 2: GET /api/exams/:admissionNumber/:examType/:term/:year/pdf. Direct REST endpoint fallback if the POST endpoint is unreachable.");
addBullet("Tier 3: Client-side jsPDF Generation. Compiles an identical vector PDF directly in the browser with jsPDF if backend connectivity is offline.");
addBullet("Tier 4: Print Dialog Window. Opens a formatted HTML printable view (window.print()) as a guaranteed fail-safe.");

addSubTitle("State Management & API Communication");
addBullet("UserContext: React Context storing the authenticated user object, admission number, and role.");
addBullet("api.js (Axios): Automatically attaches Authorization: Bearer <token> to every outbound HTTP request.");
addBullet("config.js: Centralized endpoint resolver pointing to production Render backend with localhost fallback.");

// ==========================================
// 7. SETUP, CONFIGURATION & DEPLOYMENT
// ==========================================
doc.addPage();
addHeaderBanner("6. Setup & Deployment Guide", "Installation, Environment Variables & Cloud Hosting");

addSubTitle("1. Backend Environment Setup (.env)");
addCodeBlock(
`PORT=5000
MONGO_URI=mongodb+srv://<user>:<password>@cluster0.mongodb.net/schoolDB?retryWrites=true&w=majority
JWT_SECRET=your_jwt_access_secret_key
JWT_REFRESH_SECRET=your_jwt_refresh_secret_key
BASE_URL=https://smb.onrender.com
VITE_API_URL=https://smb.onrender.com
CELCOM_API_KEY=124309f610521606b8d82bd240e7e0a6
CELCOM_PARTNER_ID=1374
CELCOM_SHORTCODE=LISKANJOY
CELCOM_BASE_URL=https://isms.celcomafrica.com/api/services/sendsms/`
);

addSubTitle("2. Frontend Environment Setup (.env)");
addCodeBlock(
`VITE_API_URL=https://smb.onrender.com/api`
);

addSubTitle("3. Local Development Startup Commands");
addParagraph("Run the backend server:");
addCodeBlock(
`cd "C:\\Users\\pc owner\\Documents\\EduSphere-backend"
npm install
npm run dev     # Runs server via nodemon on http://localhost:5000`
);

addParagraph("Run the frontend application:");
addCodeBlock(
`cd "C:\\Users\\pc owner\\Documents\\EduSphere-frontend"
npm.cmd install
npm.cmd run dev # Starts Vite server on http://localhost:5173`
);

addSubTitle("4. Production Build & Cloud Deployment");
addBullet("Frontend Deployment (Vercel): Build command 'npm run build', output directory 'dist'. vercel.json handles client-side SPA route rewrites to /index.html.");
addBullet("Backend Deployment (Render): Deployed as a Node.js web service running 'npm start' with environment variables configured in Render Dashboard.");
addBullet("Database (MongoDB Atlas): Automated daily snapshots, replica set cluster with TLS encryption in transit and at rest.");

// ==========================================
// FOOTERS ON ALL PAGES
// ==========================================
const totalPages = doc.bufferedPageRange().count;
for (let i = 0; i < totalPages; i++) {
  doc.switchToPage(i);
  doc.rect(50, 785, 495, 0.5).strokeColor(borderColor).stroke();
  doc.fillColor(gray).font("Helvetica").fontSize(8);
  doc.text(
    "Liskan Joy Academy — EduSphere Complete System Documentation",
    50,
    792,
    { align: "left" }
  );
  doc.text(
    `Page ${i + 1} of ${totalPages}`,
    450,
    792,
    { width: 95, align: "right" }
  );
}

doc.end();

writeStream.on("finish", () => {
  console.log("PDF documentation generated successfully at:", outputPath);
  process.exit(0);
});
