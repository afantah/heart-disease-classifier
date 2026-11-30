# Heart Disease Classification

Binary classification of heart disease (0 = No, 1 = Yes) on the 500-patient hospital dataset,
with a web app (FastAPI + HTML), **CardioScreen**, deployed on Vercel.

**App features:** patient assessment form with live clinical flags (BP, cholesterol, BMI), BMI calculator,
risk monitor with probability and Low/Moderate/High risk level, a breakdown of which readings drive each
prediction, personalised next-step advice, printable PDF patient report, screening history saved in the browser
(search + CSV export), batch screening of CSV/Excel files (up to 1,000 patients), and a model insights page
(metrics, confusion matrix, feature importance, model comparison).

- **Live app:** `<add your Vercel URL here>`
- **Author:** `<Name> — <Student ID>`

## Project structure

```
├── app.py                         # FastAPI app: serves the web page + /api/predict
├── templates/index.html           # web page (form → calls /api/predict)
├── vercel.json                    # Vercel config (keeps data/notebooks/figures out of the bundle)
├── .python-version                # Python 3.13 for Vercel
├── data/hospital_synthetic_dataset.xlsx
├── notebooks/heart_disease_classification.ipynb   # EDA, preprocessing, training, evaluation
├── figures/                       # all plots saved by the notebook (fig01–fig09)
├── model/
│   ├── heart_disease_pipeline.joblib   # OneHotEncoder + StandardScaler + tuned model
│   ├── model_metadata.json             # chosen model, hyperparameters, test metrics
│   ├── cv_results.csv                  # 5-fold CV scores of all base models
│   └── test_results.csv                # test-set scores of all models
├── requirements.txt               # runtime dependencies (installed by Vercel)
└── requirements-dev.txt           # + notebook dependencies
```

## Pipeline

1. **Preprocessing:** `OneHotEncoder` on `sex`, `smoker`, `diabetes`, `family_history`; `StandardScaler`
   on the numeric features. Both are in a `ColumnTransformer`, fitted only on the training split.
2. **Split:** 80/20 stratified train/test (`random_state=42`).
3. **Base models:** Logistic Regression, KNN, Decision Tree, Random Forest, Gradient Boosting and SVM,
   compared against a majority-class baseline with 5-fold stratified CV.
4. **Tuning:** `GridSearchCV` (ROC-AUC) on the top two models.
5. **Evaluation:** accuracy, precision, recall, F1, ROC-AUC, confusion matrix, ROC curves and permutation importance.

## Run locally

```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
jupyter notebook notebooks/heart_disease_classification.ipynb   # retrains & saves the model
uvicorn app:app --reload        # open http://127.0.0.1:8000
```

## API

| Method | Route | Purpose |
|---|---|---|
| GET | `/` | Web page |
| POST | `/api/predict` | Prediction, risk level and factor breakdown for one patient (JSON body, see below) |
| POST | `/api/predict-batch` | Predictions for up to 1,000 patients: `{"patients": [ ... ]}` |
| GET | `/api/model-info` | Model details, test metrics, confusion matrix, feature importance |
| GET | `/api/docs` | Interactive Swagger documentation |

```json
{"age": 68, "sex": "Male", "blood_pressure": 150, "cholesterol": 260, "bmi": 31.5,
 "smoker": "Yes", "diabetes": "Yes", "physical_activity": 0, "family_history": "Yes", "stress_level": 8}
```

## Deploy on Vercel

1. Push this repository to GitHub.
2. Go to https://vercel.com/new and **Import** the repository. Vercel detects FastAPI from `requirements.txt`
   and uses `app.py` as the entrypoint. Leave the defaults and click **Deploy**.
3. Copy the production URL (`https://<project>.vercel.app`) into this README and into the report.
4. Each later `git push` to `main` redeploys the app automatically.

CLI alternative: `npm i -g vercel` → `vercel` (preview) → `vercel --prod`.

> Academic project only. This is not a medical device.
