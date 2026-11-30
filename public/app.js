/**
 * CardioPredict AI - Frontend Logic & Dual Inference Engine
 * Provides reactive UI bindings, presets, SVG gauge animation,
 * interactive clinical threshold mode switching, and dual-mode inference.
 */

// Model parameters matching trained pipeline (Single Source of Truth)
const CLIENT_MODEL = {
  features: [
    "age", "blood_pressure", "cholesterol", "bmi", "physical_activity", "stress_level",
    "sex_Male", "smoker_Yes", "diabetes_Yes", "family_history_Yes"
  ],
  means: [55.4675, 132.8825, 220.97, 29.045, 2.0175, 4.9025],
  scales: [14.3181, 26.8096, 43.9665, 6.3731, 1.4026, 2.5996],
  intercept: 0.03018,
  coefficients: [
    -0.0578, // age
    -0.1027, // blood_pressure
    -0.0312, // cholesterol
    0.0191,  // bmi
    0.0249,  // physical_activity
    -0.0366, // stress_level
    0.0362,  // sex_Male (One-Hot Encoded)
    0.3541,  // smoker_Yes (One-Hot Encoded, verified statistical risk factor)
    -0.0221, // diabetes_Yes (One-Hot Encoded)
    -0.0185  // family_history_Yes (One-Hot Encoded)
  ]
};

// Preset Profiles
const PRESETS = {
  healthy: {
    age: 36, sex: "Female", blood_pressure: 105, cholesterol: 175,
    bmi: 22.4, smoker: "No", diabetes: "No", physical_activity: 4, family_history: "No", stress_level: 2
  },
  borderline: {
    age: 56, sex: "Male", blood_pressure: 135, cholesterol: 215,
    bmi: 27.8, smoker: "No", diabetes: "No", physical_activity: 2, family_history: "Yes", stress_level: 5
  },
  highrisk: {
    age: 68, sex: "Male", blood_pressure: 165, cholesterol: 270,
    bmi: 33.5, smoker: "Yes", diabetes: "Yes", physical_activity: 0, family_history: "Yes", stress_level: 8
  }
};

// Threshold Mode Descriptions
const THRESHOLD_DESCRIPTIONS = {
  "0.50": {
    label: "T = 0.50 (Standard Baseline)",
    hint: "Standard 50% cutoff for routine diagnostic assessment (Holdout Recall: 69.8%, 16 false negatives)."
  },
  "0.46": {
    label: "T = 0.46 (Balanced F1)",
    hint: "Optimized cutoff maximizing F1 score (Holdout Recall: 81.1%, reclaims 6 borderline cardiac patients)."
  },
  "0.42": {
    label: "T = 0.42 (High-Sensitivity)",
    hint: "Aggressive early-detection triage cutoff catching 88.7% of disease cases (reclaims 10 patients, FN drops to 6)."
  }
};

document.addEventListener("DOMContentLoaded", () => {
  let currentThreshold = 0.50;

  // UI Element References
  const form = document.getElementById("prediction-form");
  const ageInput = document.getElementById("age");
  const bpInput = document.getElementById("blood_pressure");
  const cholInput = document.getElementById("cholesterol");
  const bmiInput = document.getElementById("bmi");
  const actInput = document.getElementById("physical_activity");
  const stressInput = document.getElementById("stress_level");

  const ageVal = document.getElementById("age-val");
  const bpVal = document.getElementById("bp-val");
  const cholVal = document.getElementById("chol-val");
  const bmiVal = document.getElementById("bmi-val");
  const actVal = document.getElementById("act-val");
  const stressVal = document.getElementById("stress-val");

  const progressCircle = document.getElementById("progress-circle");
  const probPercent = document.getElementById("prob-percent");
  const riskBadge = document.getElementById("risk-badge");
  const diagnosisText = document.getElementById("diagnosis-text");
  const diagnosisExp = document.getElementById("diagnosis-explanation");
  const riskFactorsList = document.getElementById("risk-factors-list");
  const protectiveFactorsList = document.getElementById("protective-factors-list");
  const guidanceText = document.getElementById("guidance-text");
  const vectorDisplay = document.getElementById("encoded-vector-display");
  const statusIndicator = document.getElementById("status-indicator");
  const statusText = document.getElementById("status-text");

  const currentThresholdLabel = document.getElementById("current-threshold-label");
  const thresholdHint = document.getElementById("threshold-hint");
  const thresholdGroup = document.getElementById("threshold-group");

  // Gauge calculation
  const radius = progressCircle.r.baseVal.value;
  const circumference = 2 * Math.PI * radius;
  progressCircle.style.strokeDasharray = `${circumference} ${circumference}`;
  progressCircle.style.strokeDashoffset = circumference;

  function setGauge(percent) {
    const offset = circumference - (percent / 100) * circumference;
    progressCircle.style.strokeDashoffset = offset;
    probPercent.textContent = `${percent.toFixed(1)}%`;

    if (percent < 35) {
      progressCircle.style.stroke = "#10b981"; // green
    } else if (percent < 60) {
      progressCircle.style.stroke = "#f59e0b"; // amber
    } else {
      progressCircle.style.stroke = "#ef4444"; // red
    }
  }

  // Update slider badge displays
  function updateSliderLabels() {
    ageVal.textContent = `${ageInput.value} yrs`;
    bpVal.textContent = `${bpInput.value} mmHg`;
    cholVal.textContent = `${cholInput.value} mg/dL`;
    bmiVal.textContent = `${parseFloat(bmiInput.value).toFixed(1)} kg/m²`;
    actVal.textContent = `${actInput.value} days/wk`;
    stressVal.textContent = `${stressInput.value} / 9`;
  }

  [ageInput, bpInput, cholInput, bmiInput, actInput, stressInput].forEach(slider => {
    slider.addEventListener("input", () => {
      updateSliderLabels();
      runAssessment();
    });
  });

  // Toggle button handlers
  function setupToggle(groupId, hiddenInputId) {
    const group = document.getElementById(groupId);
    const hidden = document.getElementById(hiddenInputId);
    group.querySelectorAll(".toggle-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        group.querySelectorAll(".toggle-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        hidden.value = btn.dataset.val;
        runAssessment();
      });
    });
  }

  setupToggle("sex-group", "sex");
  setupToggle("smoker-group", "smoker");
  setupToggle("diabetes-group", "diabetes");
  setupToggle("family-group", "family_history");

  // Threshold Switcher Handlers
  if (thresholdGroup) {
    thresholdGroup.querySelectorAll(".threshold-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        thresholdGroup.querySelectorAll(".threshold-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        currentThreshold = parseFloat(btn.dataset.threshold);
        
        const thKey = currentThreshold.toFixed(2);
        if (THRESHOLD_DESCRIPTIONS[thKey]) {
          currentThresholdLabel.textContent = THRESHOLD_DESCRIPTIONS[thKey].label;
          thresholdHint.textContent = THRESHOLD_DESCRIPTIONS[thKey].hint;
        }
        runAssessment();
      });
    });
  }

  // Presets handler
  document.querySelectorAll(".preset-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      const p = PRESETS[btn.dataset.preset];
      if (!p) return;

      ageInput.value = p.age;
      bpInput.value = p.blood_pressure;
      cholInput.value = p.cholesterol;
      bmiInput.value = p.bmi;
      actInput.value = p.physical_activity;
      stressInput.value = p.stress_level;

      setToggleValue("sex-group", "sex", p.sex);
      setToggleValue("smoker-group", "smoker", p.smoker);
      setToggleValue("diabetes-group", "diabetes", p.diabetes);
      setToggleValue("family-group", "family_history", p.family_history);

      updateSliderLabels();
      runAssessment();
    });
  });

  function setToggleValue(groupId, hiddenId, val) {
    const hidden = document.getElementById(hiddenId);
    hidden.value = val;
    const group = document.getElementById(groupId);
    group.querySelectorAll(".toggle-btn").forEach(b => {
      if (b.dataset.val === val) {
        b.classList.add("active");
      } else {
        b.classList.remove("active");
      }
    });
  }

  function getFormData() {
    return {
      age: parseFloat(ageInput.value),
      sex: document.getElementById("sex").value,
      blood_pressure: parseFloat(bpInput.value),
      cholesterol: parseFloat(cholInput.value),
      bmi: parseFloat(bmiInput.value),
      smoker: document.getElementById("smoker").value,
      diabetes: document.getElementById("diabetes").value,
      physical_activity: parseFloat(actInput.value),
      family_history: document.getElementById("family_history").value,
      stress_level: parseFloat(stressInput.value),
      threshold: currentThreshold
    };
  }

  // Client-Side Math Fallback (One-Hot Encoded Pipeline)
  function clientInference(data, cutoff) {
    const numVals = [
      data.age, data.blood_pressure, data.cholesterol, data.bmi, data.physical_activity, data.stress_level
    ];
    const scaledNums = numVals.map((v, i) => (v - CLIENT_MODEL.means[i]) / CLIENT_MODEL.scales[i]);

    // One-Hot Encoding (drop='if_binary'): Male=1, Smoker Yes=1, Diabetes Yes=1, Family History Yes=1
    const sexMale = data.sex === "Male" ? 1.0 : 0.0;
    const smokerYes = data.smoker === "Yes" ? 1.0 : 0.0;
    const diabetesYes = data.diabetes === "Yes" ? 1.0 : 0.0;
    const familyYes = data.family_history === "Yes" ? 1.0 : 0.0;

    const encodedVector = [...scaledNums, sexMale, smokerYes, diabetesYes, familyYes];

    let z = CLIENT_MODEL.intercept;
    for (let i = 0; i < encodedVector.length; i++) {
      z += CLIENT_MODEL.coefficients[i] * encodedVector[i];
    }
    const prob = 1.0 / (1.0 + Math.exp(-z));
    const percent = prob * 100;
    const pred = prob >= cutoff ? 1 : 0;

    let tier = "Moderate Risk";
    let badgeClass = "moderate";
    if (percent < 35) {
      tier = "Low Risk";
      badgeClass = "low";
    } else if (percent > 60) {
      tier = "High Risk";
      badgeClass = "high";
    }

    // Elevated Risk Factors
    const riskFactors = [];
    if (smokerYes) riskFactors.push({ text: "Active Tobacco Smoking (verified statistical risk driver, p=0.048)", level: "red" });
    if (data.blood_pressure >= 140) riskFactors.push({ text: `Stage 2 Hypertension (${data.blood_pressure} mmHg)`, level: "red" });
    else if (data.blood_pressure >= 130) riskFactors.push({ text: `Stage 1 Hypertension (${data.blood_pressure} mmHg)`, level: "amber" });
    if (data.cholesterol >= 240) riskFactors.push({ text: `High Total Serum Cholesterol (${data.cholesterol} mg/dL)`, level: "amber" });
    else if (data.cholesterol >= 200) riskFactors.push({ text: `Borderline High Cholesterol (${data.cholesterol} mg/dL)`, level: "amber" });
    if (data.bmi >= 30) riskFactors.push({ text: `Obesity category BMI (${data.bmi.toFixed(1)} kg/m²)`, level: "amber" });
    else if (data.bmi >= 25) riskFactors.push({ text: `Overweight BMI (${data.bmi.toFixed(1)} kg/m²)`, level: "amber" });
    if (diabetesYes) riskFactors.push({ text: "Diagnosed Diabetes Mellitus comorbidity", level: "amber" });
    if (familyYes) riskFactors.push({ text: "Familial predisposition / positive cardiovascular history", level: "amber" });
    if (data.physical_activity <= 1) riskFactors.push({ text: "Sedentary lifestyle (Low weekly physical activity)", level: "amber" });
    if (data.stress_level >= 7) riskFactors.push({ text: `Severe perceived psychological stress (${data.stress_level}/9)`, level: "amber" });
    if (riskFactors.length === 0) riskFactors.push({ text: "No acute elevated cardiovascular risk indicators", level: "green" });

    // Protective Factors
    const protectiveFactors = [];
    if (!smokerYes) protectiveFactors.push({ text: "Non-smoker (Zero active tobacco exposure)", level: "green" });
    if (data.blood_pressure < 120) protectiveFactors.push({ text: `Optimal Resting Blood Pressure (${data.blood_pressure} mmHg)`, level: "green" });
    if (data.cholesterol < 200) protectiveFactors.push({ text: `Desirable Serum Cholesterol (${data.cholesterol} mg/dL)`, level: "green" });
    if (data.bmi >= 18.5 && data.bmi < 25.0) protectiveFactors.push({ text: `Healthy Normal Body Mass Index (${data.bmi.toFixed(1)} kg/m²)`, level: "green" });
    if (data.physical_activity >= 3) protectiveFactors.push({ text: `High Regular Physical Activity (${data.physical_activity} days/week)`, level: "green" });
    if (!diabetesYes) protectiveFactors.push({ text: "No Diagnosed Diabetes Mellitus", level: "green" });
    if (!familyYes) protectiveFactors.push({ text: "No Reported Cardiovascular Family History", level: "green" });
    if (data.stress_level <= 3) protectiveFactors.push({ text: "Low Perceived Stress Level", level: "green" });
    if (protectiveFactors.length === 0) protectiveFactors.push({ text: "Standard baseline clinical profile", level: "amber" });

    // Diagnosis label reflecting cutoff
    let diagLabel = "Negative (Low Likelihood of Disease)";
    if (pred === 1) {
      if (cutoff === 0.42 && prob < 0.50) {
        diagLabel = "Positive (High-Sensitivity Triage Alert)";
      } else if (cutoff === 0.46 && prob < 0.50) {
        diagLabel = "Positive (Balanced F1 Reclaimed Case)";
      } else {
        diagLabel = "Positive (Heart Disease Indicated)";
      }
    }

    return {
      prediction: pred,
      diagnosis: diagLabel,
      probability_percent: percent,
      threshold_used: cutoff,
      risk_tier: tier,
      badge_class: badgeClass,
      risk_factors: riskFactors,
      protective_factors: protectiveFactors,
      encoded_vector: {
        "age (scaled)": scaledNums[0].toFixed(3),
        "blood_pressure (scaled)": scaledNums[1].toFixed(3),
        "cholesterol (scaled)": scaledNums[2].toFixed(3),
        "bmi (scaled)": scaledNums[3].toFixed(3),
        "physical_activity (scaled)": scaledNums[4].toFixed(3),
        "stress_level (scaled)": scaledNums[5].toFixed(3),
        "sex_Male (OHE)": sexMale,
        "smoker_Yes (OHE)": smokerYes,
        "diabetes_Yes (OHE)": diabetesYes,
        "family_history_Yes (OHE)": familyYes
      }
    };
  }

  // Render Result to UI
  function renderResult(res) {
    setGauge(res.probability_percent);

    riskBadge.textContent = res.risk_tier;
    riskBadge.className = `badge ${res.badge_class}`;

    diagnosisText.textContent = res.diagnosis;

    // Format explanation according to threshold mode
    const prob = res.probability_percent / 100;
    const cutoff = res.threshold_used || currentThreshold;

    if (res.prediction === 1) {
      if (cutoff < 0.50 && prob < 0.50) {
        diagnosisExp.textContent = `Patient risk probability (${res.probability_percent.toFixed(1)}%) meets the adjusted clinical threshold (T = ${cutoff.toFixed(2)}). Under standard 0.50 cutoff this patient would be missed as a false negative.`;
      } else {
        diagnosisExp.textContent = `Multiple clinical markers indicate elevated probability (${res.probability_percent.toFixed(1)}% ≥ T=${cutoff.toFixed(2)}) of underlying cardiovascular disease.`;
      }
      guidanceText.textContent = "Immediate clinical consultation with a cardiologist recommended. Implement smoking cessation protocol, formal lipid management, and structured hypertension therapy.";
    } else {
      diagnosisExp.textContent = `Patient evaluated risk (${res.probability_percent.toFixed(1)}%) remains safely below the clinical threshold (T = ${cutoff.toFixed(2)}).`;
      guidanceText.textContent = "Maintain current balanced cardiovascular lifestyle. Continue regular routine health checkups and balanced nutrition.";
    }

    // Render Risk Factors
    riskFactorsList.innerHTML = "";
    res.risk_factors.forEach(f => {
      const li = document.createElement("li");
      li.innerHTML = `<span class="bullet ${f.level}"></span> ${f.text}`;
      riskFactorsList.appendChild(li);
    });

    // Render Protective Factors
    if (protectiveFactorsList) {
      protectiveFactorsList.innerHTML = "";
      res.protective_factors.forEach(f => {
        const li = document.createElement("li");
        li.innerHTML = `<span class="bullet ${f.level}"></span> ${f.text}`;
        protectiveFactorsList.appendChild(li);
      });
    }

    // Render Encoded Vector
    vectorDisplay.innerHTML = "";
    for (const [k, v] of Object.entries(res.encoded_vector)) {
      const item = document.createElement("div");
      item.className = "vector-item";
      item.innerHTML = `<span>${k}</span><strong>${v}</strong>`;
      vectorDisplay.appendChild(item);
    }
  }

  // Core Assessment Runner
  async function runAssessment() {
    const data = getFormData();

    try {
      const response = await fetch("/api/predict", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data)
      });

      if (response.ok) {
        const apiRes = await response.json();
        statusIndicator.className = "status-indicator online";
        statusText.textContent = "API Active";

        const formattedRisk = apiRes.contributing_risk_factors.map(t => ({
          text: t,
          level: t.includes("Smoking") || t.includes("Hypertension") || t.includes("Stage 2") ? "red" : "amber"
        }));

        const formattedProt = apiRes.protective_factors.map(t => ({
          text: t,
          level: "green"
        }));

        renderResult({
          prediction: apiRes.prediction,
          diagnosis: apiRes.diagnosis,
          probability_percent: apiRes.probability_percent,
          threshold_used: apiRes.threshold_used,
          risk_tier: apiRes.risk_tier,
          badge_class: apiRes.badge_color === "red" ? "high" : apiRes.badge_color === "amber" ? "moderate" : "low",
          risk_factors: formattedRisk,
          protective_factors: formattedProt,
          encoded_vector: apiRes.encoded_feature_vector
        });
        return;
      }
    } catch (err) {
      // Fallback silently to client inference
    }

    // Client-side fallback
    statusIndicator.className = "status-indicator client";
    statusText.textContent = "Client Engine";
    const clientRes = clientInference(data, currentThreshold);
    renderResult(clientRes);
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    runAssessment();
  });

  // Initial calculation
  updateSliderLabels();
  runAssessment();
});
