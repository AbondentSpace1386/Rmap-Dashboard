from openpyxl import load_workbook
import json
import sys
import time

def read_rows(source):
    """Yield (sheet_name, row_dict) one row at a time."""
    wb = load_workbook(source, read_only=True, data_only=True)
    try:
        for ws in wb.worksheets:
            rows = ws.iter_rows(values_only=True)
            header = next(rows, None)  # first row holds column names
            if header is None:
                continue
            columns = [
                str(h) if h is not None else f"column_{i}"
                for i, h in enumerate(header, start=1)
            ]
            for values in rows:
                if all(v is None for v in values):
                    continue  # skip empty rows
                yield ws.title, dict(zip(columns, values))
    finally:
        wb.close()
if __name__ == "__main__":
    for sheet, row in read_rows("Backend/Credo_Router_Data.xlsx"):
        print(json.dumps({"sheet": sheet, **row}, default=str, ensure_ascii=False))
        time.sleep(1)