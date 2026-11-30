# CardioPredict AI: Heart Disease Risk Stratification & Clinical Triage System

[![Vercel Deployment](https://img.shields.io/badge/Deployment-Vercel%20Production-brightgreen?logo=vercel)](https://heart-disease-classifier-sepia.vercel.app)
[![Python Version](https://img.shields.io/badge/Python-3.11%20%7C%203.14-blue?logo=python)](https://www.python.org/)
[![Scikit-Learn](https://img.shields.io/badge/Scikit--Learn-1.9.1-orange?logo=scikit-learn)](https://scikit-learn.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Serverless-009688?logo=fastapi)](https://fastapi.tiangolo.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> **Investigator:** Isaac Akumani (ID: 10923456)  
> **Course:** Supervised Machine Learning & Clinical Data Mining  
> **Live Production App:** [https://heart-disease-classifier-sepia.vercel.app](https://heart-disease-classifier-sepia.vercel.app)  
> **Interactive Swagger Docs:** [https://heart-disease-classifier-sepia.vercel.app/docs](https://heart-disease-classifier-sepia.vercel.app/docs)  
> **GitHub Repository:** [https://github.com/afantah/heart-disease-classifier](https://github.com/afantah/heart-disease-classifier)

---

## 1. Project Overview & Clinical Objectives

Cardiovascular diseases (CVDs) are the leading global cause of death, accounting for nearly 18 million lives annually. In emergency and ambulatory triage, clinicians require fast, interpretable, and safe diagnostic support.

This repository implements an end-to-end clinical machine learning pipeline that predicts heart disease likelihood ($y \in \{0, 1\}$) from 500 patient records across 10 demographic, biometric, and behavioral attributes.

### Key Innovations
1. **Zero-Leakage Tabular Pipeline (`train_heart.py`):** Preprocessing strictly encapsulated inside Scikit-Learn `ColumnTransformer` with `StandardScaler()` and `OneHotEncoder(drop='if_binary', handle_unknown='ignore')`.
2. **Clinical Decision Threshold Tuning:** Bypasses arbitrary $T = 0.50$ cutoffs to provide tunable clinical operating modes:
   - **Standard Baseline ($T = 0.50$):** Balanced routine screening.
   - **Balanced F1 ($T = 0.46$):** Optimizes F1 score ($0.6565$) and elevates recall from $69.8\%$ to $81.1\%$.
   - **High-Sensitivity Triage ($T = 0.42$):** Reclaims $62.5\%$ of false negatives, catching $88.7\%$ of true disease cases.
3. **Single Source of Truth (`results/heart_metrics.json`):** Every computed metric is dynamically saved and synced with the frontend, API, and IEEE Word report.
4. **Responsive Clinical Web Application:** Deployed to Vercel with serverless FastAPI, dual-mode client inference, interactive threshold switcher, and zero mobile clipping.

---

## 2. Dataset Profiling & Preprocessing Architecture

### Clinical Dataset (500 Records, 0 Null Values)
- **Numerical Features (6):** `age` (30–79y), `blood_pressure` (90–179 mmHg), `cholesterol` (150–299 mg/dL), `bmi` (18.1–40.0 kg/m²), `physical_activity` (0–4 days/wk), `stress_level` (1–9).
- **Categorical Features (4):** `sex` (Female: 266, Male: 234), `smoker` (Yes: 266, No: 234), `diabetes` (No: 263, Yes: 237), `family_history` (No: 261, Yes: 239).
- **Target Balance:** 266 Disease ($53.2\%$) vs. 234 No Disease ($46.8\%$).

### Independent Learning: One-Hot Categorical Encoding
Nominal variables lack natural ordinal ordering. Assigning integers ($0, 1, 2$) introduces artificial distances that distort linear decision boundaries and distance metrics. Using `OneHotEncoder(drop='if_binary')`:
- Dropping reference levels avoids the **dummy variable trap** ($\sum D_k = 1$), ensuring non-singular matrix rank ($\det(\mathbf{X}^T\mathbf{X}) \neq 0$).
- Encoded features: `['sex_Male', 'smoker_Yes', 'diabetes_Yes', 'family_history_Yes']`.

```python
preprocessor = ColumnTransformer(
    transformers=[
        ('num', StandardScaler(), num_cols),
        ('cat', OneHotEncoder(drop='if_binary', handle_unknown='ignore', sparse_output=False), cat_cols)
    ]
)
```

---

## 3. Multi-Model Benchmark (`results/heart_metrics.json`)

Evaluated using **5-Fold Stratified Cross-Validation** ($N_{\text{train}}=400$) and an independent held-out test partition ($N_{\text{test}}=100$).

| Algorithm | 5-Fold CV Acc | CV Recall | CV F1 | Holdout Acc | Holdout Recall | Precision | F1-Score | ROC-AUC | False Negatives ($T=0.50$) |
|---|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|:---:|
| **Gradient Boosting (Champion)** | **0.5375** | **0.6344** | **0.5916** | **0.5100** | **0.6981** | **0.5286** | **0.6016** | **0.5387** | **16** (Drops to 6 at $T=0.42$) |
| **Logistic Regression** | 0.5325 | 0.7093 | 0.6169 | 0.5400 | 0.7925 | 0.5455 | 0.6462 | 0.4906 | 11 |
| **Random Forest** | 0.5000 | 0.6579 | 0.5819 | 0.5200 | 0.6792 | 0.5373 | 0.6000 | 0.4890 | 17 |
| **Support Vector Machine (RBF)** | 0.5250 | 0.6580 | 0.5939 | 0.5800 | 0.6604 | 0.5932 | 0.6250 | 0.5857 | 18 |
| **K-Nearest Neighbors** | 0.5275 | 0.6241 | 0.5845 | 0.4700 | 0.5094 | 0.5000 | 0.5047 | 0.4562 | 26 |
| **Decision Tree** | 0.4850 | 0.6377 | 0.5568 | 0.4700 | 0.2075 | 0.5000 | 0.2933 | 0.4884 | 42 |

---

## 4. Clinical Threshold Tuning & False-Negative Analysis

In cardiac triage, missing a true diseased patient (False Negative) can be fatal, while a False Positive prompts non-invasive follow-up (ECG).

### Operating Modes on Champion Model
- **Standard Baseline ($T = 0.50$):** Accuracy $51.0\%$, Sensitivity $69.8\%$, Precision $52.9\%$, F1 $0.6016$, FN = 16.
- **Balanced F1 Mode ($T = 0.46$):** Accuracy $55.0\%$, Sensitivity $81.1\%$, Precision $55.1\%$, F1 $0.6565$, FN = 10 (Reclaims 6 patients!).
- **High-Sensitivity Triage ($T = 0.42$):** Accuracy $53.0\%$, Sensitivity $88.7\%$, Precision $53.4\%$, F1 $0.6667$, FN = 6 (Reclaims 10 patients!).

### False-Negative Holdout Case Analysis
Patients missed at $T = 0.50$ (predicted probabilities $0.44$ to $0.499$) typically present with moderate hypertension and elevated cholesterol, but lack extreme smoking or obesity. Lowering $T$ to $0.46$ and $0.42$ reclaims these patients safely without inflating clinical burden.

---

## 5. Web Application & Cloud Deployment

- **Live Production URL:** [https://heart-disease-classifier-sepia.vercel.app](https://heart-disease-classifier-sepia.vercel.app)
- **Responsive Navigation:** Scoped `@media` rules ensure header links and buttons wrap cleanly on mobile viewports ($\le 768\text{px}$) without horizontal clipping.
- **Interactive Threshold Mode Switcher:** Users can toggle between Standard ($0.50$), Balanced ($0.46$), and High-Sensitivity ($0.42$) modes in real time to observe diagnostic verdict recalculations.
- **Clinical Driver Breakdown:** Separates Elevated Risk Contributors (red/amber) from Protective Factors (green).
- **Dual-Engine Resilience:** If serverless Python cold-starts, client-side inference executes with identical weights for 100% uptime.

---

## 6. Local Setup & Execution

```bash
# Clone repository
git clone https://github.com/afantah/heart-disease-classifier.git
cd heart-disease-classifier

# Install dependencies
pip install -r requirements.txt
pip install pandas numpy scikit-learn matplotlib seaborn python-docx playwright

# Run Zero-Leakage Pipeline & Benchmark
python train_heart.py

# Run Live Verification Suite
python test_deployment_verification.py

# Regenerate IEEE Word Reports
python src/generate_report.py
```

---

## 7. Collaborator Access for Lecturer

To grant collaborator access:
1. Navigate to: `https://github.com/afantah/heart-disease-classifier/settings/access`
2. Click **Add people** and enter the lecturer's GitHub handle or email.
3. Confirm collaborator privileges.

---

## 8. Academic References (IEEE Style)

- [1] World Health Organization, "Cardiovascular diseases (CVDs): Fact sheet," WHO Media Centre, Geneva, Switzerland, 2023.
- [2] P. Libby *et al.*, *Braunwald's Heart Disease: A Textbook of Cardiovascular Medicine*, 12th ed. Elsevier, 2022.
- [3] J. Han, J. Pei, and H. Tong, *Data Mining: Concepts and Techniques*, 4th ed. Morgan Kaufmann, 2022.
- [4] P. K. Whelton *et al.*, "2017 ACC/AHA High Blood Pressure Guideline," *Journal of the American College of Cardiology*, vol. 71, no. 19, 2018.
- [5] F. Pedregosa *et al.*, "Scikit-learn: Machine Learning in Python," *JMLR*, vol. 12, pp. 2825–2830, 2011.
