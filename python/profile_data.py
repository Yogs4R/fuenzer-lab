"""Profile a tabular data file (CSV/XLSX) and print a compact JSON summary.

Usage: python3 .fuenzer/profile_data.py inputs/survey.csv [more files...]
Writes analysis/profile.json and prints the same JSON.
"""
import json
import os
import sys

import pandas as pd


def load(path):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".xlsx", ".xls"):
        return pd.read_excel(path)
    if ext == ".tsv":
        return pd.read_csv(path, sep="\t")
    return pd.read_csv(path, sep=None, engine="python")  # sniff , or ;


def profile(path):
    df = load(path)
    cols = []
    for name in df.columns:
        s = df[name]
        col = {"name": str(name), "dtype": str(s.dtype), "missing": int(s.isna().sum())}
        if pd.api.types.is_numeric_dtype(s):
            d = s.describe()
            col.update({k: round(float(d[k]), 3) for k in ("mean", "std", "min", "max") if k in d})
        else:
            col["unique"] = int(s.nunique())
            if col["unique"] < len(df):  # skip ID-like columns
                top = s.astype(str).value_counts().head(8)
                col["top"] = {str(k): int(v) for k, v in top.items()}
        cols.append(col)
    return {
        "file": path,
        "rows": int(len(df)),
        "columns": cols,
        "head": json.loads(df.head(3).to_json(orient="records")),
    }


def main():
    files = sys.argv[1:]
    if not files:
        sys.exit("usage: profile_data.py FILE [FILE...]")
    out = {"files": []}
    for f in files:
        try:
            out["files"].append(profile(f))
        except Exception as e:  # report and continue with other files
            out["files"].append({"file": f, "error": str(e)})
    os.makedirs("analysis", exist_ok=True)
    with open("analysis/profile.json", "w") as fh:
        json.dump(out, fh, indent=2, ensure_ascii=False)
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
