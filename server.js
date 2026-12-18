

const express = require("express");
const session = require("express-session");
const { Pool } = require("pg");
const path = require("path");

const app = express();

app.set("trust proxy", 1);

// PostgreSQL connection
if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is missing.");
}

const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: process.env.NODE_ENV === "production"
        ? { rejectUnauthorized: false }
        : undefined
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "strict",
        secure: process.env.NODE_ENV === "production",
        maxAge: 30 * 60 * 1000
    }
}));

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

if (!process.env.SESSION_SECRET || !ADMIN_USERNAME || !ADMIN_PASSWORD) {
    throw new Error("Admin environment variables are missing.");
}

// Create database table
async function setupDatabase() {
    await db.query(`
        CREATE TABLE IF NOT EXISTS users (
            id SERIAL PRIMARY KEY,
            browser TEXT,
            language TEXT,
            "screenSize" TEXT,
            platform TEXT,
            "submittedAt" TEXT
        )
    `);
}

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

    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        req.session.isAdmin = true;

        return req.session.save(() => {
            res.redirect("/admin.html");
        });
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

// Save submitted information
app.post("/submit", async (req, res) => {
    try {
        const { browser, language, screenSize, platform } = req.body;

        if (!browser || !language || !screenSize || !platform) {
            return res.status(400).json({
                message: "Please provide all required details."
            });
        }

        const submittedAt = new Date().toLocaleString();

        await db.query(
            `INSERT INTO users
            (browser, language, "screenSize", platform, "submittedAt")
            VALUES ($1, $2, $3, $4, $5)`,
            [browser, language, screenSize, platform, submittedAt]
        );

        res.json({
            message: "Details saved successfully!"
        });
    } catch (error) {
        console.error("Save error:", error);
        res.status(500).json({
            message: "Could not save details."
        });
    }
});

// Protected dashboard data
app.get("/admin/data", async (req, res) => {
    if (!req.session.isAdmin) {
        return res.status(401).json({
            message: "Unauthorized"
        });
    }

    try {
        const result = await db.query(
            'SELECT * FROM users ORDER BY id DESC'
        );

        res.json(result.rows);
    } catch (error) {
        console.error("Dashboard error:", error);
        res.status(500).json({
            message: "Could not load data."
        });
    }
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

// Public files
app.use(express.static(__dirname, {
    index: false,
    dotfiles: "ignore"
}));

// Start server after database setup
const PORT = process.env.PORT || 3000;

setupDatabase()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
        });
    })
    .catch((error) => {
        console.error("Database setup failed:", error);
        process.exit(1);
    });




