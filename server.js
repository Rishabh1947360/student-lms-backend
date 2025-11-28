import express from "express";
import cors from "cors";
import bodyParser from "body-parser";
import { Low } from "lowdb";
import { JSONFile } from "lowdb/node";
import { nanoid } from "nanoid";
import jwt from "jsonwebtoken";
import path from "path";
import { fileURLToPath } from "url";

const SECRET = "replace_this_with_env_secret";

// Fix __dirname (ESM)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// DB file
const file = path.join(__dirname, "db.json");
const adapter = new JSONFile(file);

// Default structure REQUIRED by lowdb v6+
const defaultData = {
  users: [
    {
      id: "stud1",
      username: "student1",
      password: "password",
      name: "Student One",
      role: "student",
    },
  ],
  academic: [
    {
      id: "a1",
      studentId: "stud1",
      title: "Math Midterm",
      score: 78,
      max: 100,
      date: "2025-11-01",
    },
  ],
  sports: [
    {
      id: "s1",
      studentId: "stud1",
      event: "Basketball - Intercollege",
      position: "2nd",
      date: "2025-02-14",
    },
  ],
  rubrics: [],
};

const db = new Low(adapter, defaultData);

// Load DB or create with defaults
await db.read();
await db.write();

const app = express();
app.use(cors());
app.use(bodyParser.json());

/* -------------------- AUTH -------------------- */
app.post("/api/login", async (req, res) => {
  const { username, password } = req.body;

  await db.read();

  const user = db.data.users.find(
    (u) => u.username === username && u.password === password
  );

  if (!user) return res.status(401).json({ message: "Invalid credentials" });

  const token = jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    SECRET,
    { expiresIn: "8h" }
  );

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
    },
  });
});

/* -------------------- Middleware -------------------- */
function authMiddleware(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).json({ message: "Missing token" });

  const token = auth.split(" ")[1];

  try {
    req.user = jwt.verify(token, SECRET);
  } catch (err) {
    return res.status(401).json({ message: "Invalid token" });
  }

  next();
}

/* -------------------- API ROUTES -------------------- */

app.get("/api/me", authMiddleware, async (req, res) => {
  await db.read();
  const user = db.data.users.find((u) => u.id === req.user.id);
  res.json({ user });
});

/* ---- Academic ---- */
app.get("/api/academic", authMiddleware, async (req, res) => {
  await db.read();
  res.json(db.data.academic.filter((a) => a.studentId === req.user.id));
});

app.post("/api/academic", authMiddleware, async (req, res) => {
  await db.read();
  const entry = { id: nanoid(), studentId: req.user.id, ...req.body };
  db.data.academic.push(entry);
  await db.write();
  res.json(entry);
});

/* ---- Sports ---- */
app.get("/api/sports", authMiddleware, async (req, res) => {
  await db.read();
  res.json(db.data.sports.filter((s) => s.studentId === req.user.id));
});

app.post("/api/sports", authMiddleware, async (req, res) => {
  await db.read();
  const entry = { id: nanoid(), studentId: req.user.id, ...req.body };
  db.data.sports.push(entry);
  await db.write();
  res.json(entry);
});

/* ---- Rubrics ---- */
app.get("/api/rubrics", authMiddleware, async (req, res) => {
  await db.read();
  res.json(db.data.rubrics);
});

app.post("/api/rubrics", authMiddleware, async (req, res) => {
  await db.read();
  const entry = { id: nanoid(), ...req.body };
  db.data.rubrics.push(entry);
  await db.write();
  res.json(entry);
});

/* -------------------- HEALTH CHECK (REQUIRED FOR DEPLOY) -------------------- */
app.get("/", (req, res) => {
  res.send("Backend OK ✔️");
});

/* -------------------- START SERVER -------------------- */
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log("Backend running on", PORT));
