#!/usr/bin/env python3
"""Run BloxRox locally with: python start_bloxrox.py"""

from __future__ import annotations

import argparse
import getpass
import hashlib
import http.server
import io
import json
import re
import secrets
import sqlite3
import threading
import time
import webbrowser
import zipfile
from collections.abc import Iterator
from contextlib import contextmanager
from http.cookies import CookieError, SimpleCookie
from pathlib import Path
from urllib.parse import urlsplit


ROOT = Path(__file__).resolve().parent
DATABASE = Path.home() / ".bloxrox" / "accounts.sqlite3"
COOKIE_NAME = "bloxrox_session"
SESSION_SECONDS = 30 * 24 * 60 * 60
PASSWORD_ITERATIONS = 310_000
MAX_REQUEST_BYTES = 4096


@contextmanager
def connect_database() -> Iterator[sqlite3.Connection]:
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    try:
        yield connection
        connection.commit()
    except BaseException:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database():
    with connect_database() as connection:
        connection.execute(
            """CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                username TEXT NOT NULL COLLATE NOCASE UNIQUE,
                password_hash BLOB NOT NULL,
                password_salt BLOB NOT NULL,
                created_at INTEGER NOT NULL,
                role TEXT NOT NULL DEFAULT 'user'
            )"""
        )
        columns = {row["name"] for row in connection.execute("PRAGMA table_info(users)")}
        if "role" not in columns:
            connection.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'")
        connection.execute(
            """CREATE TABLE IF NOT EXISTS sessions (
                token_hash BLOB PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires_at INTEGER NOT NULL
            )"""
        )
        connection.execute("DELETE FROM sessions WHERE expires_at <= ?", (int(time.time()),))


def reset_admin_password():
    password = getpass.getpass("Choose a new BloxRox admin password (8–128 characters): ")
    confirmation = getpass.getpass("Confirm the new password: ")
    if not 8 <= len(password) <= 128:
        raise SystemExit("Admin password must be 8–128 characters.")
    if password != confirmation:
        raise SystemExit("The passwords did not match; no changes were made.")
    salt = secrets.token_bytes(16)
    with connect_database() as connection:
        connection.execute("BEGIN IMMEDIATE")
        admin = connection.execute(
            "SELECT id FROM users WHERE role = 'admin' LIMIT 1"
        ).fetchone()
        if admin:
            user_id = admin["id"]
        else:
            existing = connection.execute(
                "SELECT id FROM users WHERE username = ?", ("BloxRox",)
            ).fetchone()
            if existing:
                user_id = existing["id"]
            else:
                cursor = connection.execute(
                    """INSERT INTO users (username, password_hash, password_salt, created_at, role)
                       VALUES ('BloxRox', ?, ?, ?, 'admin')""",
                    (hash_password(password, salt), salt, int(time.time())),
                )
                user_id = cursor.lastrowid
        connection.execute(
            """UPDATE users SET username = 'BloxRox', password_hash = ?,
               password_salt = ?, role = 'admin' WHERE id = ?""",
            (hash_password(password, salt), salt, user_id),
        )
        connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
    print("BloxRox admin password updated. Start the server and log in as BloxRox.")


def hash_password(password: str, salt: bytes) -> bytes:
    return hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PASSWORD_ITERATIONS)


def token_digest(token: str) -> bytes:
    return hashlib.sha256(token.encode("utf-8", errors="replace")).digest()


class BloxRoxHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, format, *args):
        print(f"[BloxRox] {self.address_string()} - {format % args}")

    def send_json(self, status: int, payload: dict, cookie: str | None = None):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def session_token(self) -> str | None:
        cookie_header = self.headers.get("Cookie", "")
        cookies = SimpleCookie()
        try:
            cookies.load(cookie_header)
        except (CookieError, ValueError):
            return None
        morsel = cookies.get(COOKIE_NAME)
        return morsel.value if morsel else None

    def signed_in_user(self):
        token = self.session_token()
        if not token:
            return None
        with connect_database() as connection:
            return connection.execute(
                """SELECT users.id, users.username, users.role
                   FROM sessions JOIN users ON users.id = sessions.user_id
                   WHERE sessions.token_hash = ? AND sessions.expires_at > ?""",
                (token_digest(token), int(time.time())),
            ).fetchone()

    def create_session(self, user_id: int) -> str:
        token = secrets.token_urlsafe(32)
        expires_at = int(time.time()) + SESSION_SECONDS
        with connect_database() as connection:
            connection.execute(
                "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
                (token_digest(token), user_id, expires_at),
            )
        return f"{COOKIE_NAME}={token}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESSION_SECONDS}"

    def do_GET(self):
        path = urlsplit(self.path).path
        if path == "/download/bloxrox.zip":
            self.send_bundle()
            return
        if path == "/api/me":
            user = self.signed_in_user()
            self.send_json(200, {
                "user": user["username"] if user else None,
                "isAdmin": bool(user and user["role"] == "admin"),
                "adminSetupNeeded": not self.admin_exists(),
            })
            return
        if path == "/api/admin/users":
            user = self.signed_in_user()
            if not user or user["role"] != "admin":
                self.send_json(403, {"error": "Admin access required."})
                return
            with connect_database() as connection:
                users = connection.execute(
                    "SELECT id, username, role, created_at FROM users ORDER BY created_at DESC"
                ).fetchall()
            self.send_json(200, {"users": [
                {"id": row["id"], "username": row["username"], "role": row["role"], "createdAt": row["created_at"]}
                for row in users
            ]})
            return
        if path.startswith("/api/"):
            self.send_json(404, {"error": "Not found."})
            return
        super().do_GET()

    def admin_exists(self) -> bool:
        with connect_database() as connection:
            return connection.execute(
                "SELECT 1 FROM users WHERE role = 'admin' LIMIT 1"
            ).fetchone() is not None

    def send_bundle(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            for filename in ("index.html", "style.css", "app.js", "start_bloxrox.py"):
                archive.write(ROOT / filename, f"BloxRox/{filename}")
            archive.writestr(
                "BloxRox/START_HERE.txt",
                "BloxRox local app\n\n"
                "1. Extract this folder.\n"
                "2. Run: python start_bloxrox.py\n"
                "3. Your browser opens the local site. Press Ctrl+C in the terminal to stop it.\n\n"
                "On first run, open Log in and set a password for the BloxRox admin account.\n"
                "To reset that password later, run: python start_bloxrox.py --reset-admin-password\n\n"
                "Only Python 3 is required. Accounts are saved locally on this computer.\n",
            )
        body = output.getvalue()
        self.send_response(200)
        self.send_header("Content-Type", "application/zip")
        self.send_header("Content-Disposition", 'attachment; filename="BloxRox.zip"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_json(400, {"error": "Invalid request."})
            return None
        if length < 1 or length > MAX_REQUEST_BYTES:
            self.send_json(413 if length > MAX_REQUEST_BYTES else 400, {"error": "Invalid request size."})
            return None
        try:
            body = json.loads(self.rfile.read(length))
        except (json.JSONDecodeError, UnicodeDecodeError):
            self.send_json(400, {"error": "Invalid JSON."})
            return None
        if not isinstance(body, dict):
            self.send_json(400, {"error": "Invalid request."})
            return None
        return body

    def do_POST(self):
        path = urlsplit(self.path).path
        if path not in ("/api/signup", "/api/login", "/api/logout", "/api/admin/setup"):
            self.send_json(404, {"error": "Not found."})
            return
        data = self.read_json()
        if data is None:
            return
        if path == "/api/logout":
            token = self.session_token()
            if token:
                with connect_database() as connection:
                    connection.execute("DELETE FROM sessions WHERE token_hash = ?", (token_digest(token),))
            self.send_json(
                200,
                {"user": None, "isAdmin": False, "adminSetupNeeded": not self.admin_exists()},
                f"{COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
            )
            return

        username = data.get("username")
        password = data.get("password")
        if not isinstance(username, str) or not isinstance(password, str):
            self.send_json(400, {"error": "Enter a username and password."})
            return
        username = username.strip()
        if path == "/api/admin/setup":
            if username.casefold() != "bloxrox":
                self.send_json(400, {"error": "The administrator username must be BloxRox."})
                return
            if not 8 <= len(password) <= 128:
                self.send_json(400, {"error": "Choose a password between 8 and 128 characters."})
                return
            salt = secrets.token_bytes(16)
            with connect_database() as connection:
                connection.execute("BEGIN IMMEDIATE")
                if connection.execute("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").fetchone():
                    self.send_json(409, {"error": "The BloxRox administrator is already set up."})
                    return
                existing = connection.execute(
                    "SELECT id FROM users WHERE username = ?", ("BloxRox",)
                ).fetchone()
                if existing:
                    user_id = existing["id"]
                    connection.execute(
                        """UPDATE users SET username = 'BloxRox', password_hash = ?,
                           password_salt = ?, role = 'admin' WHERE id = ?""",
                        (hash_password(password, salt), salt, user_id),
                    )
                else:
                    cursor = connection.execute(
                        """INSERT INTO users (username, password_hash, password_salt, created_at, role)
                           VALUES ('BloxRox', ?, ?, ?, 'admin')""",
                        (hash_password(password, salt), salt, int(time.time())),
                    )
                    user_id = cursor.lastrowid
                connection.execute("DELETE FROM sessions WHERE user_id = ?", (user_id,))
            self.send_json(200, {"user": "BloxRox", "isAdmin": True, "adminSetupNeeded": False},
                           self.create_session(user_id))
            return
        if path == "/api/signup":
            if not re.fullmatch(r"[A-Za-z0-9_]{3,20}", username):
                self.send_json(400, {"error": "Use 3–20 letters, numbers, or underscores for your username."})
                return
            if not 8 <= len(password) <= 128:
                self.send_json(400, {"error": "Your password must be 8–128 characters long."})
                return
            if username.casefold() == "bloxrox":
                self.send_json(409, {"error": "BloxRox is reserved for the administrator."})
                return
            salt = secrets.token_bytes(16)
            try:
                with connect_database() as connection:
                    cursor = connection.execute(
                        "INSERT INTO users (username, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?)",
                        (username, hash_password(password, salt), salt, int(time.time())),
                    )
                    user_id = cursor.lastrowid
            except sqlite3.IntegrityError:
                self.send_json(409, {"error": "That username is already taken."})
                return
            is_admin = False
        else:
            with connect_database() as connection:
                user = connection.execute(
                    "SELECT id, username, password_hash, password_salt, role FROM users WHERE username = ?",
                    (username,),
                ).fetchone()
            if not user or len(password) > 128 or not secrets.compare_digest(
                hash_password(password, user["password_salt"]), user["password_hash"]
            ):
                self.send_json(401, {"error": "Username or password is incorrect."})
                return
            user_id = user["id"]
            username = user["username"]
            is_admin = user["role"] == "admin"

        cookie = self.create_session(user_id)
        self.send_json(200, {
            "user": username,
            "isAdmin": is_admin,
            "adminSetupNeeded": not self.admin_exists(),
        }, cookie)

    def do_DELETE(self):
        path = urlsplit(self.path).path
        match = re.fullmatch(r"/api/admin/users/([0-9]+)", path)
        if not match:
            self.send_json(404, {"error": "Not found."})
            return
        admin = self.signed_in_user()
        if not admin or admin["role"] != "admin":
            self.send_json(403, {"error": "Admin access required."})
            return
        user_id = int(match.group(1))
        with connect_database() as connection:
            target = connection.execute(
                "SELECT id, role FROM users WHERE id = ?", (user_id,)
            ).fetchone()
            if not target:
                self.send_json(404, {"error": "User not found."})
                return
            if target["role"] == "admin" or target["id"] == admin["id"]:
                self.send_json(403, {"error": "The administrator account cannot be removed here."})
                return
            connection.execute("DELETE FROM users WHERE id = ?", (user_id,))
        self.send_json(200, {"deleted": user_id})


class BloxRoxServer(http.server.ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True


def main():
    parser = argparse.ArgumentParser(description="Start the BloxRox website and local account service.")
    parser.add_argument("--port", type=int, default=8000, help="Local web port (default: 8000)")
    parser.add_argument("--no-browser", action="store_true", help="Do not open a browser automatically")
    parser.add_argument(
        "--reset-admin-password",
        action="store_true",
        help="Set a new BloxRox admin password in this terminal",
    )
    args = parser.parse_args()
    initialize_database()
    if args.reset_admin_password:
        reset_admin_password()
        return
    server = BloxRoxServer(("127.0.0.1", args.port), BloxRoxHandler)
    url = f"http://127.0.0.1:{server.server_address[1]}/"
    print(f"BloxRox is running at {url}")
    print(f"Account database: {DATABASE}")
    print("Press Ctrl+C to stop the server.")
    if not args.no_browser:
        threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping BloxRox...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
