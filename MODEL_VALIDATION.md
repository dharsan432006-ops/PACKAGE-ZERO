# Model Validation & Epistemic Standards

Model validation in PACKAGE-ZERO is implemented in `evaluateModelValidation` (`src/server/engines.ts`) and exposed via `POST /api/engines/validate-model` and the **Materials & Models → Model Validation Lab** tab.

## 1. Error Metrics & Guarded Statistics

For a dataset of $N \ge 1$ reference vs. predicted pairs $(y_i, \hat{y}_i)$ with residuals $r_i = \hat{y}_i - y_i$:

- **MAE:** $\frac{1}{N}\sum |r_i|$
- **RMSE:** $\sqrt{\frac{1}{N}\sum r_i^2}$
- **Bias (Mean Residual):** $\frac{1}{N}\sum r_i$
- **Residual Distribution:** `minResidual`, `medianResidual`, `maxResidual`, `stdDevResidual`, and 95% confidence interval on mean residual `meanResidualCi95` ($\text{bias} \pm 1.96\,s / \sqrt{N}$, computed only when $N \ge 3$).
- **Guarded MAPE (%):** Omitted (`null`) if all reference values equal zero (`|y_i| <= 1e-9`).
- **Guarded $R^2$:** Computed as $1 - \text{SS}_{\text{res}} / \text{SS}_{\text{tot}}$ only when $N \ge 3$ and reference variance $\text{SS}_{\text{tot}} > 10^{-12}$; otherwise explicitly returned as `null`.

## 2. Epistemic Outcome Gating

Validation runs return an explicit `validationOutcome` and `epistemicDisclaimer`:

1. **`SYNTHETIC_BENCHMARK_ONLY`**: Forced automatically whenever `dataOrigin` is `SYNTHETIC_DEMO` or `CALCULATED_SIMULATION`, regardless of whether numeric thresholds (`maxRmse`, `minR2`) pass. Synthetic datasets verify code/algebraic consistency only and never count as physical validation.
2. **`CRITERIA_MET_LITERATURE_OR_LAB`**: Returned when `dataOrigin` is empirical/literature (`LITERATURE_DERIVED`, `PUBLISHED_EXPERIMENTAL`, `MEASURED_LAB`) and all supplied `validationCriteria` (`maxRmse`, `minR2`) pass.
3. **`CRITERIA_FAILED`**: Returned when `dataOrigin` is empirical/literature and one or more acceptance criteria fail.
4. **`NOT_VALIDATED`**: Returned when no quantitative acceptance criteria were configured.

## 3. Reproducibility & Export

Validation runs record `modelVersion`, `datasetVersion`, `independentVariable`, `dependentVariable`, `parameterSnapshot`, and `evaluatedAt`. Saved validation runs persist in `WorkspaceContext.validationRecords` and are included in **Reports & Export** PDF, CSV, Markdown, and JSON Reproducibility Bundles.
