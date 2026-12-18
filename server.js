



const express = require("express");
const session = require("express-session");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();

// Database setup
const db = new Database("devices.db");

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        browser TEXT,
        language TEXT,
        screenSize TEXT,
        platform TEXT,
        submittedAt TEXT
    )
`);

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use(session({
    secret: process.env.SESSION_SECRET || "change-this-secret-before-hosting",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: false,
        maxAge: 30 * 60 * 1000
    }
}));

// Admin login details
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || "Zishan's site";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "Zishan@123";

// Home page
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "index.html"));
});

// Login page
app.get("/login", (req, res) => {
    res.sendFile(path.join(__dirname, "login.html"));
});

// Login verification
app.post("/login", (req, res) => {
    const { username, password } = req.body;

    if (
        username === ADMIN_USERNAME &&
        password === ADMIN_PASSWORD
    ) {
        req.session.isAdmin = true;
        return res.redirect("/admin.html");
    }

    res.status(401).send(
        "Invalid username or password. <a href='/login'>Try again</a>"
    );
});

// Protected dashboard
app.get("/admin.html", (req, res) => {
    if (!req.session.isAdmin) {
        return res.redirect("/login");
    }

    res.sendFile(path.join(__dirname, "admin.html"));
});

// Save submitted device information
app.post("/submit", (req, res) => {
    const {
        browser,
        language,
        screenSize,
        platform
    } = req.body;

    if (!browser || !language || !screenSize || !platform) {
        return res.status(400).json({
            message: "Please provide all required details."
        });
    }

    const submittedAt = new Date().toLocaleString();

    const insert = db.prepare(`
        INSERT INTO users
        (browser, language, screenSize, platform, submittedAt)
        VALUES (?, ?, ?, ?, ?)
    `);

    insert.run(
        browser,
        language,
        screenSize,
        platform,
        submittedAt
    );

    res.json({
        message: "Details saved successfully!"
    });
});

// Protected dashboard data
app.get("/admin/data", (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({
            message: "Unauthorized"
        });
    }

    const users = db.prepare(
        "SELECT * FROM users ORDER BY id DESC"
    ).all();

    res.json(users);
});

// Logout
app.post("/logout", (req, res) => {
    if (!req.session.isAdmin) {
        return res.sendStatus(401);
    }

    req.session.destroy(() => {
        res.redirect("/login");
    });
});

// Public files (keep this last)
app.use(express.static(__dirname, {
    index: false,
    dotfiles: "ignore"
}));

// Start server
app.listen(3000, () => {
    console.log("Server running at http://localhost:3000");
});
