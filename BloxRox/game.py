#!/usr/bin/env python3
"""Start BloxRox and open the 3D game player."""

import sys

from start_bloxrox import main as start_server


if __name__ == "__main__":
    sys.argv.extend(("--page", "game"))
    if getattr(sys, "frozen", False):
        sys.argv.append("--desktop")
    start_server()
