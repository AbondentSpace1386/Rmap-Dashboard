import asyncio
import json
import math
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from Backend.json_reder import read_rows

EXCEL_FILE = "Backend/logs/credo_router_capture.jsonl"  # path to your file

# Stored as text in Excel, but should be numbers
NUMERIC = {f"payload.{c}" for c in ("csq", "rsrp", "rsrq", "sinr", "flowrx", "flowtx")}

app = FastAPI(title="Rmap-Dashboard")

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_methods=["*"],
    allow_headers=["*"],
)


def clean(column, value):
    if isinstance(value, str):
        value = value.strip()
        if value == "":
            return None
    if column in NUMERIC and value is not None:
        try:
            number = float(value)
        except (TypeError, ValueError):
            return None
        return number if math.isfinite(number) else None
    return value


def load_messages():
    messages = []
    for sheet, row in read_rows(EXCEL_FILE):
        item = {column: clean(column, value) for column, value in row.items()}
        payload = json.dumps({"sheet": sheet, **item}, default=str)
        messages.append(f"data: {payload}\n\n")
    return messages


async def stream_rows():
    last_modified = None
    while True:
        try:
            modified = os.path.getmtime(EXCEL_FILE)
            if modified != last_modified:
                messages = await asyncio.to_thread(load_messages)
                yield "event: reset\ndata: {}\n\n"
                for message in messages:
                    yield message
                last_modified = modified
            else:
                yield ": ping\n\n"
        except Exception as e:
            print("Could not read file:", e)
        await asyncio.sleep(2)


@app.get("/dashboard")
async def dashboard():
    return StreamingResponse(stream_rows(), media_type="text/event-stream")