#!/usr/bin/env python3
"""Run BloxRox locally with: python start_bloxrox.py"""

from __future__ import annotations

import argparse
import getpass
import hashlib
import http.server
import io
import json
import math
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
MAX_ROOM_JOIN_BYTES = 131072
ROOM_TIMEOUT_SECONDS = 20
ROOM_LOCK = threading.RLock()
ROOM_PLAYERS: dict[str, dict[str, dict]] = {}
ROOM_MESSAGES: dict[str, list[dict]] = {}
ROOM_MESSAGE_IDS: dict[str, int] = {}
ROOM_CHAT_TIMES: dict[str, float] = {}
ROOM_GAMES: dict[str, dict] = {}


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
        connection.execute(
            """CREATE TABLE IF NOT EXISTS avatars (
                user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                appearance TEXT NOT NULL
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


def validate_appearance(value) -> dict | None:
    if not isinstance(value, dict):
        return None
    outfit = value.get("outfit")
    face = value.get("face")
    if not isinstance(outfit, str) or not re.fullmatch(r"#[\da-fA-F]{6}", outfit):
        return None
    if not isinstance(face, str) or face not in {"smile", "happy", "cool", "sleepy", "surprised", "neutral"}:
        return None
    return {"outfit": outfit.lower(), "face": face}


def bounded_number(value, minimum: float, maximum: float) -> float:
    if isinstance(value, (int, float)):
        try:
            number = float(value)
        except OverflowError:
            return 0.0
        if math.isfinite(number):
            return max(minimum, min(maximum, number))
    return 0.0


def validate_shared_game(value, game_id: str) -> dict | None:
    if not isinstance(value, dict) or value.get("id") != game_id:
        return None
    title = value.get("title")
    creator = value.get("creator")
    description = value.get("description", "")
    colors = value.get("colors")
    blocks = value.get("world")
    if not isinstance(title, str) or not title.strip() or len(title) > 60:
        return None
    if not isinstance(creator, str) or not creator.strip() or len(creator) > 20:
        return None
    if not isinstance(description, str) or len(description) > 240:
        return None
    if not isinstance(colors, list) or len(colors) != 2 or any(
        not isinstance(color, str) or not re.fullmatch(r"#[\da-fA-F]{6}", color)
        for color in colors
    ):
        return None
    if not isinstance(blocks, list) or len(blocks) > 768:
        return None
    shared_blocks = []
    for block in blocks:
        if not isinstance(block, dict):
            return None
        x, y, z, color = block.get("x"), block.get("y"), block.get("z"), block.get("color")
        if (type(x) is not int or not 0 <= x < 8 or type(y) is not int or not 0 <= y < 8 or
                type(z) is not int or not 1 <= z <= 12):
            return None
        if not isinstance(color, str) or not re.fullmatch(r"#[\da-fA-F]{6}", color):
            return None
        shared_blocks.append({"x": x, "y": y, "z": z, "color": color.lower()})
    return {
        "id": game_id,
        "title": title.strip(),
        "description": description,
        "creator": creator.strip(),
        "colors": [color.lower() for color in colors],
        "world": shared_blocks,
        "createdByPlayer": True,
    }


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
            avatar = self.user_avatar(user["id"]) if user else None
            self.send_json(200, {
                "user": user["username"] if user else None,
                "isAdmin": bool(user and user["role"] == "admin"),
                "adminSetupNeeded": not self.admin_exists(),
                "avatar": avatar,
            })
            return
        room_match = re.fullmatch(r"/api/room/([A-Za-z0-9_-]{1,80})", path)
        if room_match:
            self.send_room(room_match.group(1))
            return
        if path == "/api/avatar":
            user = self.signed_in_user()
            if not user:
                self.send_json(401, {"error": "Log in to load your published avatar."})
                return
            self.send_json(200, {"avatar": self.user_avatar(user["id"])})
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

    def user_avatar(self, user_id: int) -> dict:
        with connect_database() as connection:
            row = connection.execute(
                "SELECT appearance FROM avatars WHERE user_id = ?", (user_id,)
            ).fetchone()
        if not row:
            return {"outfit": "#466fd0", "face": "smile"}
        try:
            appearance = json.loads(row["appearance"])
        except json.JSONDecodeError:
            print(f"[BloxRox] Ignoring invalid saved avatar for account {user_id}.")
            return {"outfit": "#466fd0", "face": "smile"}
        return validate_appearance(appearance) or {"outfit": "#466fd0", "face": "smile"}

    def room_identity(self, create: bool = False):
        user = self.signed_in_user()
        if user:
            return f"user:{user['id']}", user["username"], user["role"] == "admin", None
        cookie_header = self.headers.get("Cookie", "")
        cookies = SimpleCookie()
        try:
            cookies.load(cookie_header)
        except (CookieError, ValueError):
            cookies = SimpleCookie()
        cookie = cookies.get("bloxrox_guest")
        guest_id = cookie.value if cookie else None
        if not guest_id and create:
            guest_id = secrets.token_urlsafe(24)
            return f"guest:{guest_id}", f"Guest-{guest_id[:4].upper()}", False, (
                f"bloxrox_guest={guest_id}; Path=/; HttpOnly; SameSite=Lax; Max-Age={SESSION_SECONDS}"
            )
        if guest_id and re.fullmatch(r"[A-Za-z0-9_-]{20,40}", guest_id):
            return f"guest:{guest_id}", f"Guest-{guest_id[:4].upper()}", False, None
        return None, None, False, None

    def send_room(self, game_id: str):
        player_id, _, _, _ = self.room_identity()
        now = time.time()
        with ROOM_LOCK:
            players = ROOM_PLAYERS.setdefault(game_id, {})
            for key, player in list(players.items()):
                if now - player["updated"] > ROOM_TIMEOUT_SECONDS:
                    del players[key]
            messages = ROOM_MESSAGES.get(game_id, [])[-50:]
            shared_game = ROOM_GAMES.get(game_id)
            response_players = [
                {key: value for key, value in player.items() if key != "updated"}
                for key, player in players.items()
            ]
        self.send_json(200, {
            "players": response_players,
            "messages": messages,
            "selfId": player_id,
            "sharedGame": shared_game,
        })

    def do_PUT(self):
        if urlsplit(self.path).path != "/api/avatar":
            self.send_json(404, {"error": "Not found."})
            return
        user = self.signed_in_user()
        if not user:
            self.send_json(401, {"error": "Log in to publish your avatar."})
            return
        data = self.read_json()
        if data is None:
            return
        appearance = validate_appearance(data.get("avatar"))
        if not appearance:
            self.send_json(400, {"error": "Choose a valid outfit color and face."})
            return
        with connect_database() as connection:
            connection.execute(
                """INSERT INTO avatars (user_id, appearance) VALUES (?, ?)
                   ON CONFLICT(user_id) DO UPDATE SET appearance = excluded.appearance""",
                (user["id"], json.dumps(appearance)),
            )
        self.send_json(200, {"avatar": appearance, "published": True})

    def send_bundle(self):
        output = io.BytesIO()
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            filenames = (
                "index.html", "game.html", "studio.html", "style.css", "app.js", "theme.js",
                "world3d.js", "game-page.js", "studio.js", "start_bloxrox.py",
                "game.py", "studio.py",
            )
            for filename in filenames:
                archive.write(ROOT / filename, f"BloxRox/{filename}")
            for folder in ("assets", "vendor"):
                for file_path in sorted((ROOT / folder).rglob("*")):
                    if file_path.is_file():
                        archive.write(file_path, f"BloxRox/{file_path.relative_to(ROOT).as_posix()}")
            archive.writestr(
                "BloxRox/START_HERE.txt",
                "BloxRox local app\n\n"
                "1. Extract this folder.\n"
                "2. Run: python start_bloxrox.py for the home page.\n"
                "   Run: python game.py to open the 3D player.\n"
                "   Run: python studio.py to open BloxRox Studio.\n"
                "3. Your browser opens the selected page. Press Ctrl+C to stop the server.\n\n"
                "On first run, open Log in and set a password for the BloxRox admin account.\n"
                "To reset that password later, run: python start_bloxrox.py --reset-admin-password\n\n"
                "For multiplayer with friends on your Wi-Fi, run: python start_bloxrox.py --host 0.0.0.0\n"
                "Share your computer's LAN address and the same game link. The server is local-network only.\n\n"
                "Python 3 is required. Three.js and the supplied player rig are bundled locally.\n"
                "Accounts and Studio projects are saved on this computer/browser. Published avatars are saved to accounts.\n",
            )
        body = output.getvalue()
        self.send_response(200)
        self.send_header("Content-Type", "application/zip")
        self.send_header("Content-Disposition", 'attachment; filename="BloxRox.zip"')
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def read_json(self, max_bytes: int = MAX_REQUEST_BYTES):
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            self.send_json(400, {"error": "Invalid request."})
            return None
        if length < 1 or length > max_bytes:
            self.send_json(413 if length > max_bytes else 400, {"error": "Invalid request size."})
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
        room_match = re.fullmatch(r"/api/room/([A-Za-z0-9_-]{1,80})/(join|leave|chat)", path)
        if room_match:
            self.handle_room_post(room_match.group(1), room_match.group(2))
            return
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

    def handle_room_post(self, game_id: str, action: str):
        data = self.read_json(MAX_ROOM_JOIN_BYTES if action == "join" else MAX_REQUEST_BYTES)
        if data is None:
            return
        player_id, username, is_admin, guest_cookie = self.room_identity(create=action == "join")
        if not player_id:
            self.send_json(400, {"error": "Could not identify this player. Reload the game and try again."})
            return
        now = time.time()
        if action == "join":
            with ROOM_LOCK:
                has_shared_game = game_id in ROOM_GAMES
            if not has_shared_game and "game" in data:
                shared_game = validate_shared_game(data["game"], game_id)
                if not shared_game:
                    self.send_json(400, {"error": "This game could not be shared because its saved world is invalid."})
                    return
                with ROOM_LOCK:
                    ROOM_GAMES.setdefault(game_id, shared_game)
            appearance = validate_appearance(data.get("avatar")) or {"outfit": "#466fd0", "face": "smile"}
            position = data.get("position", {})
            if not isinstance(position, dict):
                position = {}
            x = bounded_number(position.get("x"), -7.3, 7.3)
            z = bounded_number(position.get("z"), -7.3, 7.3)
            y = bounded_number(position.get("y"), 0, 12)
            with ROOM_LOCK:
                players = ROOM_PLAYERS.setdefault(game_id, {})
                player = {
                    "id": player_id,
                    "username": username,
                    "isAdmin": is_admin,
                    "avatar": appearance,
                    "position": {"x": x, "y": y, "z": z, "rotation": bounded_number(position.get("rotation"), -1000, 1000)},
                    "joined": players.get(player_id, {}).get("joined", now),
                    "updated": now,
                }
                players[player_id] = player
            self.send_json(200, {"id": player_id, "username": username}, guest_cookie)
            return
        with ROOM_LOCK:
            players = ROOM_PLAYERS.setdefault(game_id, {})
            if action == "leave":
                players.pop(player_id, None)
                self.send_json(200, {"left": True})
                return
            player = players.get(player_id)
            if not player or now - player["updated"] > ROOM_TIMEOUT_SECONDS:
                self.send_json(409, {"error": "Rejoin the game before sending chat."})
                return
            message = data.get("message")
            if not isinstance(message, str):
                self.send_json(400, {"error": "Enter a chat message."})
                return
            message = message.strip()
            if not message or len(message) > 240:
                self.send_json(400, {"error": "Chat messages must be 1–240 characters."})
                return
            last_chat = ROOM_CHAT_TIMES.get(player_id, 0)
            if now - last_chat < 0.6:
                self.send_json(429, {"error": "Please wait a moment before sending another message."})
                return
            ROOM_CHAT_TIMES[player_id] = now
            next_id = ROOM_MESSAGE_IDS.get(game_id, 0) + 1
            ROOM_MESSAGE_IDS[game_id] = next_id
            entry = {
                "id": next_id,
                "username": player["username"],
                "isAdmin": player["isAdmin"],
                "text": message,
                "sentAt": int(now),
            }
            messages = ROOM_MESSAGES.setdefault(game_id, [])
            messages.append(entry)
            del messages[:-50]
        self.send_json(200, {"message": entry})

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
    parser.add_argument("--host", default="127.0.0.1", help="Bind address (use 0.0.0.0 for network play)")
    parser.add_argument("--port", type=int, default=8000, help="Local web port (default: 8000)")
    parser.add_argument("--page", choices=("home", "game", "studio"), default="home", help="Page to open")
    parser.add_argument("--desktop", action="store_true", help="Show the site in a native desktop window")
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
    server = BloxRoxServer((args.host, args.port), BloxRoxHandler)
    page = {"home": "", "game": "game.html", "studio": "studio.html"}[args.page]
    url = f"http://127.0.0.1:{server.server_address[1]}/{page}"
    print(f"BloxRox is running at {url}")
    print(f"Account database: {DATABASE}")
    print("For friends on your Wi-Fi, restart with --host 0.0.0.0 and share your LAN address plus the same game link.")
    if args.desktop:
        try:
            import webview
        except ImportError as error:
            raise SystemExit("The desktop window needs pywebview. Install it with: python -m pip install pywebview") from error
        window_title = {"home": "BloxRox", "game": "BloxRox Game", "studio": "BloxRox Studio"}[args.page]
        server_thread = threading.Thread(target=server.serve_forever, daemon=True)
        server_thread.start()
        try:
            webview.create_window(
                window_title,
                url,
                width=1280,
                height=800,
                min_size=(900, 600),
                background_color="#f4f5f8",
            )
            webview.start()
        finally:
            server.shutdown()
            server.server_close()
        return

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
