"""FastAPI inference service for the heart-disease classifier (deployed on Vercel).

Routes
  GET  /                     -> web app (templates/index.html)
  GET  /api/health           -> health check
  GET  /api/model-info       -> model details, metrics, confusion matrix, feature importance
  POST /api/predict          -> prediction + risk level + factor breakdown for one patient
  POST /api/predict-batch    -> predictions for up to 1,000 patients
  GET  /api/docs             -> interactive API documentation

Run locally:  uvicorn api.index:app --reload   (then open http://127.0.0.1:8000)
"""
import json
from pathlib import Path
from typing import List, Literal

import joblib
import pandas as pd
from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

BASE = Path(__file__).resolve().parent.parent
MODEL = joblib.load(BASE / "model" / "heart_disease_pipeline.joblib")
META = json.loads((BASE / "model" / "model_metadata.json").read_text())
INDEX_HTML = (BASE / "templates" / "index.html").read_text(encoding="utf-8")

THRESHOLD = 0.5                      # probability at or above this -> "Heart disease"
RISK_BANDS = [(0.40, "Low"), (0.60, "Moderate"), (1.01, "High")]

# Reference ("healthy" or typical) value for each feature, used to show how much each
# of the patient's values moves the model's estimate. Sex is not compared.
REFERENCE = {
    "age": 55, "blood_pressure": 120, "cholesterol": 190, "bmi": 22.5, "smoker": "No",
    "diabetes": "No", "physical_activity": 3, "family_history": "No", "stress_level": 3,
}
LABELS = {
    "age": "Age", "blood_pressure": "Blood pressure", "cholesterol": "Cholesterol", "bmi": "BMI",
    "smoker": "Smoking", "diabetes": "Diabetes", "physical_activity": "Physical activity",
    "family_history": "Family history", "stress_level": "Stress level",
}
MODIFIABLE = {"blood_pressure", "cholesterol", "bmi", "smoker", "physical_activity", "stress_level", "diabetes"}

app = FastAPI(title="Heart Disease Prediction API", version="2.0.0",
              docs_url="/api/docs", openapi_url="/api/openapi.json")


class Patient(BaseModel):
    """One patient's raw (un-encoded) features."""
    age: int = Field(..., ge=18, le=100, examples=[55])
    sex: Literal["Female", "Male"]
    blood_pressure: int = Field(..., ge=70, le=220, description="Systolic, mmHg", examples=[130])
    cholesterol: int = Field(..., ge=100, le=400, description="Total cholesterol, mg/dL", examples=[220])
    bmi: float = Field(..., ge=10, le=60, examples=[28.0])
    smoker: Literal["No", "Yes"]
    diabetes: Literal["No", "Yes"]
    physical_activity: int = Field(..., ge=0, le=4, description="0 = none … 4 = very active")
    family_history: Literal["No", "Yes"]
    stress_level: int = Field(..., ge=1, le=9, description="1 = low … 9 = high")


class Factor(BaseModel):
    feature: str
    label: str
    value: str
    reference: str
    effect: float          # change in probability vs. the reference value (+ raises risk)
    modifiable: bool


class Prediction(BaseModel):
    prediction: int
    label: str
    probability_heart_disease: float
    risk_level: Literal["Low", "Moderate", "High"]
    threshold: float
    model: str
    factors: List[Factor] = []


class Batch(BaseModel):
    patients: List[Patient] = Field(..., min_length=1, max_length=1000)


def risk_level(p: float) -> str:
    return next(name for limit, name in RISK_BANDS if p < limit)


def to_prediction(p: float, factors=None) -> Prediction:
    pred = int(p >= THRESHOLD)
    return Prediction(prediction=pred, label="Heart disease" if pred else "No heart disease",
                      probability_heart_disease=round(p, 4), risk_level=risk_level(p),
                      threshold=THRESHOLD, model=META["model_name"], factors=factors or [])


def factor_breakdown(row: dict, p: float) -> List[Factor]:
    """For each feature, swap in its reference value and measure the change in probability."""
    variants = []
    for feat, ref in REFERENCE.items():
        alt = dict(row); alt[feat] = ref
        variants.append(alt)
    alt_p = MODEL.predict_proba(pd.DataFrame(variants))[:, 1]
    out = []
    for (feat, ref), q in zip(REFERENCE.items(), alt_p):
        same = str(row[feat]) == str(ref) or (isinstance(ref, float) and abs(float(row[feat]) - ref) < 1e-9)
        out.append(Factor(feature=feat, label=LABELS[feat], value=str(row[feat]), reference=str(ref),
                          effect=0.0 if same else round(float(p - q), 4), modifiable=feat in MODIFIABLE))
    return sorted(out, key=lambda f: -abs(f.effect))


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
def home():
    return INDEX_HTML


@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/model-info")
def model_info():
    keys = ["model_name", "best_params", "test_metrics", "cv_roc_auc", "categories", "numeric_ranges",
            "n_train", "n_test", "confusion_matrix", "feature_importance", "cv_results",
            "test_results", "class_balance"]
    info = {k: META.get(k) for k in keys}
    info.update(threshold=THRESHOLD, risk_bands={"Low": "< 40%", "Moderate": "40–60%", "High": "≥ 60%"})
    return info


@app.post("/api/predict", response_model=Prediction)
def predict(patient: Patient):
    # The saved pipeline applies One-Hot Encoding + scaling itself, so raw values go straight in.
    row = patient.model_dump()
    p = float(MODEL.predict_proba(pd.DataFrame([row]))[0, 1])
    return to_prediction(p, factor_breakdown(row, p))


@app.post("/api/predict-batch", response_model=List[Prediction])
def predict_batch(batch: Batch):
    X = pd.DataFrame([pt.model_dump() for pt in batch.patients])
    return [to_prediction(float(p)) for p in MODEL.predict_proba(X)[:, 1]]
